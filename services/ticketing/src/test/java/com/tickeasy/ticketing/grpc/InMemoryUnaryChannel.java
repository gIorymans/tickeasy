package com.tickeasy.ticketing.grpc;

import io.grpc.CallOptions;
import io.grpc.Channel;
import io.grpc.ClientCall;
import io.grpc.Metadata;
import io.grpc.MethodDescriptor;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import java.util.function.BiFunction;

/** Lightweight in-memory gRPC {@link Channel} for unary adapter tests without network sockets. */
final class InMemoryUnaryChannel extends Channel {

  private final BiFunction<String, Object, Object> handler;

  InMemoryUnaryChannel(BiFunction<String, Object, Object> handler) {
    this.handler = handler;
  }

  @Override
  public <ReqT, RespT> ClientCall<ReqT, RespT> newCall(
      MethodDescriptor<ReqT, RespT> methodDescriptor, CallOptions callOptions) {
    return new InMemoryClientCall<>(methodDescriptor);
  }

  @Override
  public String authority() {
    return "in-memory";
  }

  private final class InMemoryClientCall<ReqT, RespT> extends ClientCall<ReqT, RespT> {

    private final MethodDescriptor<ReqT, RespT> methodDescriptor;
    private Listener<RespT> listener;
    private ReqT request;

    private InMemoryClientCall(MethodDescriptor<ReqT, RespT> methodDescriptor) {
      this.methodDescriptor = methodDescriptor;
    }

    @Override
    public void start(Listener<RespT> responseListener, Metadata headers) {
      this.listener = responseListener;
    }

    @Override
    public void request(int numMessages) {}

    @Override
    public void cancel(String message, Throwable cause) {}

    @Override
    public void halfClose() {
      try {
        @SuppressWarnings("unchecked")
        RespT response = (RespT) handler.apply(methodDescriptor.getFullMethodName(), request);
        listener.onHeaders(new Metadata());
        listener.onMessage(response);
        listener.onClose(Status.OK, new Metadata());
      } catch (StatusRuntimeException ex) {
        Metadata trailers = ex.getTrailers() != null ? ex.getTrailers() : new Metadata();
        listener.onClose(ex.getStatus(), trailers);
      }
    }

    @Override
    public void sendMessage(ReqT message) {
      this.request = message;
    }
  }
}
