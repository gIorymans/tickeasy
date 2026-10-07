package com.tickeasy.common.grpc;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ResourceNotFoundException;
import com.tickeasy.common.exception.UnauthorizedException;
import io.grpc.ForwardingServerCallListener;
import io.grpc.Metadata;
import io.grpc.ServerCall;
import io.grpc.ServerCallHandler;
import io.grpc.ServerInterceptor;
import io.grpc.Status;
import org.slf4j.LoggerFactory;

public class ErrorMappingInterceptor implements ServerInterceptor {
    private static final Logger logger = LoggerFactory.getLogger(ErrorMappingInterceptor.class);

    @Override
    public <ReqT, RespT> ServerCall.Listener<ReqT> interceptCall(
            ServerCall<ReqT, RespT> call,
            Metadata headers,
            ServerCallHandler<ReqT, RespT> next) {

        ServerCall.Listener<ReqT> delegate = next.startCall(call, headers);

        return new ForwardingServerCallListener.SimpleForwardingServerCallListener<ReqT>(delegate) {
            @Override
            public void onHalfClose() {
                try {
                    super.onHalfClose();
                } catch (Exception ex) {
                    handleException(call, ex);
                }
            }

            @Override
            public void onMessage(ReqT message) {
                try {
                    super.onMessage(message);
                } catch (Exception ex) {
                    handleException(call, ex);
                }
            }
            
            @Override
            public void onReady() {
                try {
                    super.onReady();
                } catch (Exception ex) {
                    handleException(call, ex);
                }
            }
        };
    }

    public static final Metadata.Key<String> ERROR_CODE_KEY = Metadata.Key.of("error-code-bin", Metadata.ASCII_STRING_MARSHALLER);

    private <ReqT, RespT> void handleException(ServerCall<ReqT, RespT> call, Exception ex) {
        logger.error("gRPC error occurred", ex);
        
        Status status;
        Metadata trailers = new Metadata();

        if (ex instanceof BusinessException) {
            BusinessException bEx = (BusinessException) ex;
            
            if (bEx.getErrorCode() != null) {
                trailers.put(ERROR_CODE_KEY, bEx.getErrorCode().name());
            }

            if (ex instanceof ResourceNotFoundException) {
                status = Status.NOT_FOUND.withDescription(ex.getMessage()).withCause(ex);
            } else if (ex instanceof UnauthorizedException) {
                status = Status.UNAUTHENTICATED.withDescription(ex.getMessage()).withCause(ex);
            } else {
                status = Status.FAILED_PRECONDITION.withDescription(ex.getMessage()).withCause(ex);
            }
        } else if (ex instanceof IllegalArgumentException) {
            status = Status.INVALID_ARGUMENT.withDescription(ex.getMessage()).withCause(ex);
        } else {
            status = Status.INTERNAL.withDescription("Internal server error").withCause(ex);
        }

        call.close(status, trailers);
    }
}
