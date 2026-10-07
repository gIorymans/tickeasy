package com.tickeasy.common.grpc;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.exception.ResourceNotFoundException;
import com.tickeasy.common.exception.UnauthorizedException;
import io.grpc.Metadata;
import io.grpc.StatusRuntimeException;

public class GrpcExceptionUtils {

    public static BusinessException extractBusinessException(StatusRuntimeException ex) {
        Metadata trailers = ex.getTrailers();
        
        if (trailers != null && trailers.containsKey(ErrorMappingInterceptor.ERROR_CODE_KEY)) {
            String errorCodeStr = trailers.get(ErrorMappingInterceptor.ERROR_CODE_KEY);
            if (errorCodeStr != null) {
                try {
                    ErrorCode errorCode = ErrorCode.valueOf(errorCodeStr);
                    String description = ex.getStatus().getDescription();
                    
                    if (errorCode == ErrorCode.RESOURCE_NOT_FOUND) {
                        return new ResourceNotFoundException(description);
                    } else if (errorCode == ErrorCode.UNAUTHORIZED) {
                        return new UnauthorizedException(description);
                    } else {
                        return new BusinessException(errorCode, description);
                    }
                } catch (IllegalArgumentException e) {
                }
            }
        }
        return null;
    }

}
