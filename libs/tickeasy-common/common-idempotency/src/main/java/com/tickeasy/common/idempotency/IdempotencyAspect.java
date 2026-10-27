package com.tickeasy.common.idempotency;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.idempotency.config.IdempotencyProperties;
import jakarta.servlet.http.HttpServletRequest;
import java.lang.annotation.Annotation;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;
import lombok.extern.slf4j.Slf4j;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.aspectj.lang.reflect.MethodSignature;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/** Applies {@link Idempotent} to controller methods. */
@Slf4j
@Aspect
public class IdempotencyAspect {

  /** Response header set to {@code true} when the response is a replay of a stored one. */
  public static final String REPLAYED_HEADER = "Idempotent-Replayed";

  private static final Pattern KEY_PATTERN = Pattern.compile("^[\\x21-\\x7E]{1,255}$");
  private static final String ANONYMOUS = "anonymous";

  private final IdempotencyStore store;
  private final ObjectMapper objectMapper;
  private final IdempotencyProperties properties;

  public IdempotencyAspect(
      IdempotencyStore store, ObjectMapper objectMapper, IdempotencyProperties properties) {
    this.store = store;
    this.objectMapper = objectMapper;
    this.properties = properties;
  }

  /**
   * Runs the method once per key and replays the stored response on retries.
   *
   * @throws BusinessException with an {@code IDEMPOTENCY_*} error code when the key is missing,
   *     invalid, reused for another request, or still in progress
   */
  @Around("@annotation(idempotent)")
  public Object handle(ProceedingJoinPoint joinPoint, Idempotent idempotent) throws Throwable {
    Method method = ((MethodSignature) joinPoint.getSignature()).getMethod();
    if (!ResponseEntity.class.isAssignableFrom(method.getReturnType())) {
      throw new IllegalStateException(
          "@Idempotent method must return ResponseEntity: " + method.toGenericString());
    }

    HttpServletRequest request = currentRequest();
    String idempotencyKey = request.getHeader(properties.getHeaderName());
    if (idempotencyKey == null || idempotencyKey.isBlank()) {
      if (idempotent.required()) {
        throw new BusinessException(ErrorCode.IDEMPOTENCY_KEY_REQUIRED);
      }
      return joinPoint.proceed();
    }
    if (!KEY_PATTERN.matcher(idempotencyKey).matches()) {
      throw new BusinessException(ErrorCode.IDEMPOTENCY_KEY_INVALID);
    }

    String storeKey = storeKey(idempotent.scope(), idempotencyKey);
    String fingerprint = fingerprint(request, method, joinPoint.getArgs());
    IdempotencyRecord claim = IdempotencyRecord.inProgress(fingerprint);

    Optional<IdempotencyRecord> existing =
        store.tryAcquire(storeKey, claim, properties.getLockTimeout());
    if (existing.isPresent()) {
      return replay(existing.get(), fingerprint);
    }

    Object result;
    try {
      result = joinPoint.proceed();
    } catch (Throwable e) {
      // Nothing was committed, so the client may retry with the same key.
      safeRelease(storeKey, claim);
      throw e;
    }

    ResponseEntity<?> response = (ResponseEntity<?>) result;
    if (response == null || response.getStatusCode().is5xxServerError()) {
      safeRelease(storeKey, claim);
      return result;
    }
    try {
      Object body = response.getBody();
      IdempotencyRecord completed =
          claim.complete(
              response.getStatusCode().value(),
              copyHeaders(response.getHeaders()),
              body == null ? null : objectMapper.writeValueAsString(body));
      if (!store.complete(storeKey, claim, completed, ttl(idempotent))) {
        log.warn(
            "Idempotency claim for scope {} expired before the request finished",
            idempotent.scope());
      }
    } catch (Exception e) {
      // The operation already succeeded; failing the response now would invite a duplicate retry.
      log.error("Failed to store idempotent response for scope {}", idempotent.scope(), e);
      safeRelease(storeKey, claim);
    }
    return result;
  }

  private ResponseEntity<JsonNode> replay(IdempotencyRecord record, String fingerprint)
      throws Exception {
    if (!record.fingerprint().equals(fingerprint)) {
      throw new BusinessException(ErrorCode.IDEMPOTENCY_KEY_REUSED);
    }
    if (record.state() != IdempotencyRecord.State.COMPLETED) {
      throw new BusinessException(ErrorCode.IDEMPOTENCY_REQUEST_IN_PROGRESS);
    }

    HttpHeaders headers = new HttpHeaders();
    if (record.headers() != null) {
      record.headers().forEach(headers::addAll);
    }
    headers.set(REPLAYED_HEADER, "true");
    JsonNode body = record.body() == null ? null : objectMapper.readTree(record.body());
    return ResponseEntity.status(record.statusCode()).headers(headers).body(body);
  }

  private String storeKey(String scope, String idempotencyKey) {
    UserContext user = UserContextHolder.get();
    String owner =
        user != null && user.getUserId() != null ? user.getUserId().toString() : ANONYMOUS;
    return properties.getKeyPrefix() + ":" + scope + ":" + owner + ":" + idempotencyKey;
  }

  /** Hashes method, path, query and JSON body so a key reused for another request is rejected. */
  private String fingerprint(HttpServletRequest request, Method method, Object[] args)
      throws Exception {
    StringBuilder source =
        new StringBuilder()
            .append(request.getMethod())
            .append('\n')
            .append(request.getRequestURI())
            .append('\n')
            .append(request.getQueryString() == null ? "" : request.getQueryString())
            .append('\n');
    Annotation[][] parameterAnnotations = method.getParameterAnnotations();
    for (int i = 0; i < parameterAnnotations.length; i++) {
      for (Annotation annotation : parameterAnnotations[i]) {
        if (annotation instanceof RequestBody) {
          source.append(objectMapper.writeValueAsString(args[i]));
        }
      }
    }
    return sha256(source.toString());
  }

  private Duration ttl(Idempotent idempotent) {
    return idempotent.ttl().isBlank()
        ? properties.getResponseTtl()
        : Duration.parse(idempotent.ttl());
  }

  private void safeRelease(String storeKey, IdempotencyRecord claim) {
    try {
      store.release(storeKey, claim);
    } catch (Exception e) {
      log.error("Failed to release idempotency key {}", storeKey, e);
    }
  }

  private static Map<String, List<String>> copyHeaders(HttpHeaders headers) {
    Map<String, List<String>> copy = new LinkedHashMap<>();
    headers.forEach((name, values) -> copy.put(name, List.copyOf(values)));
    return copy;
  }

  private static HttpServletRequest currentRequest() {
    RequestAttributes attributes = RequestContextHolder.getRequestAttributes();
    if (attributes instanceof ServletRequestAttributes servletAttributes) {
      return servletAttributes.getRequest();
    }
    throw new IllegalStateException("@Idempotent can only be used on HTTP request handlers");
  }

  private static String sha256(String value) throws NoSuchAlgorithmException {
    MessageDigest digest = MessageDigest.getInstance("SHA-256");
    return HexFormat.of().formatHex(digest.digest(value.getBytes(StandardCharsets.UTF_8)));
  }
}
