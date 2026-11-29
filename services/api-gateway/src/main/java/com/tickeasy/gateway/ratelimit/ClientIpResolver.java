package com.tickeasy.gateway.ratelimit;

import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.UnknownHostException;
import java.util.List;
import org.springframework.http.server.reactive.ServerHttpRequest;

/**
 * Finds the address of the client that sent a request, for keying per-IP rate limits.
 *
 * <p>The connection usually comes from a proxy (Traefik in the cluster), so its address alone would
 * put every client in one bucket. {@code X-Forwarded-For} is read only when the connection comes
 * from a trusted proxy, and walked from the right: each proxy appends the address it received the
 * request from, so the first address that is not a trusted proxy is the client. Entries left of it
 * were written by the client and are ignored, so a forged header cannot pick its own bucket.
 */
public class ClientIpResolver {

  public static final String FORWARDED_FOR_HEADER = "X-Forwarded-For";

  private static final String UNKNOWN = "unknown";

  private final List<Cidr> trustedProxies;

  /**
   * @param trustedProxies CIDR ranges ({@code 10.20.0.0/16}) or single addresses of the proxies
   *     allowed to set {@code X-Forwarded-For}; empty trusts no one and uses the connection address
   * @throws IllegalArgumentException when an entry is not an IP address or CIDR range
   */
  public ClientIpResolver(List<String> trustedProxies) {
    this.trustedProxies =
        trustedProxies.stream()
            .map(String::trim)
            .filter(s -> !s.isEmpty())
            .map(Cidr::parse)
            .toList();
  }

  /**
   * @param request current request
   * @return the client address as text, or {@code unknown} when the connection has none
   */
  public String resolve(ServerHttpRequest request) {
    InetSocketAddress remote = request.getRemoteAddress();
    if (remote == null || remote.getAddress() == null) {
      return UNKNOWN;
    }
    InetAddress client = remote.getAddress();
    if (!isTrusted(client)) {
      return client.getHostAddress();
    }

    List<String> forwarded = request.getHeaders().getValuesAsList(FORWARDED_FOR_HEADER);
    for (int i = forwarded.size() - 1; i >= 0; i--) {
      InetAddress hop = parseLiteral(forwarded.get(i));
      if (hop == null) {
        // Not an address we can vouch for: stop at the last hop that was trusted.
        break;
      }
      client = hop;
      if (!isTrusted(hop)) {
        break;
      }
    }
    return client.getHostAddress();
  }

  private boolean isTrusted(InetAddress address) {
    return trustedProxies.stream().anyMatch(cidr -> cidr.contains(address));
  }

  /** Parses an IP literal without DNS lookups; {@code null} for anything else. */
  private static InetAddress parseLiteral(String value) {
    String text = value.trim();
    // Only dotted IPv4 or IPv6 (has a colon) reach getByName, which then never queries DNS.
    boolean ipv4 = text.matches("\\d{1,3}(\\.\\d{1,3}){3}");
    boolean ipv6 = text.contains(":") && text.matches("[0-9a-fA-F:.]+");
    if (!ipv4 && !ipv6) {
      return null;
    }
    try {
      return InetAddress.getByName(text);
    } catch (UnknownHostException e) {
      return null;
    }
  }

  private record Cidr(byte[] network, int prefix) {

    static Cidr parse(String text) {
      int slash = text.indexOf('/');
      InetAddress address = parseLiteral(slash < 0 ? text : text.substring(0, slash));
      if (address == null) {
        throw new IllegalArgumentException("Not an IP address or CIDR range: " + text);
      }
      byte[] bytes = address.getAddress();
      int prefix;
      try {
        prefix = slash < 0 ? bytes.length * 8 : Integer.parseInt(text.substring(slash + 1));
      } catch (NumberFormatException e) {
        throw new IllegalArgumentException("Not an IP address or CIDR range: " + text, e);
      }
      if (prefix < 0 || prefix > bytes.length * 8) {
        throw new IllegalArgumentException("Prefix out of range: " + text);
      }
      return new Cidr(bytes, prefix);
    }

    boolean contains(InetAddress address) {
      byte[] bytes = address.getAddress();
      if (bytes.length != network.length) {
        return false;
      }
      int fullBytes = prefix / 8;
      for (int i = 0; i < fullBytes; i++) {
        if (bytes[i] != network[i]) {
          return false;
        }
      }
      int remainingBits = prefix % 8;
      if (remainingBits == 0) {
        return true;
      }
      int mask = 0xFF << (8 - remainingBits);
      return (bytes[fullBytes] & mask) == (network[fullBytes] & mask);
    }
  }
}
