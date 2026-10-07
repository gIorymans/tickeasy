package com.tickeasy.common.grpc;

import com.tickeasy.common.exception.BusinessException;
import io.grpc.StatusRuntimeException;
import java.util.function.Supplier;

public abstract class BaseGrpcClient {

    protected <T> T executeGrpc(Supplier<T> grpcCall) {
        try {
            return grpcCall.get();
        } catch (StatusRuntimeException ex) {
            BusinessException bEx = GrpcExceptionUtils.extractBusinessException(ex);
            if (bEx != null) {
                throw bEx;
            }
            throw ex;
        }
    }
}
