package com.tickeasy.gateway.ratelimit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.net.InetSocketAddress;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;

class ClientIpResolverTest {

  private static final String TRAEFIK_POD = "10.20.3.7";
  private static final String CLOUDFLARE_EDGE = "172.70.1.2";

  private final ClientIpResolver resolver =
      new ClientIpResolver(List.of("10.20.0.0/16", "172.64.0.0/13"));

  private static MockServerHttpRequest from(String remote, String... forwardedFor) {
    MockServerHttpRequest.BaseBuilder<?> builder =
        MockServerHttpRequest.get("/api/v1/events")
            .remoteAddress(new InetSocketAddress(remote, 40000));
    if (forwardedFor.length > 0) {
      builder.header(ClientIpResolver.FORWARDED_FOR_HEADER, forwardedFor);
    }
    return builder.build();
  }

  @Test
  void usesConnectionAddressWhenItIsNotATrustedProxy() {
    assertThat(resolver.resolve(from("203.0.113.9", "198.51.100.1"))).isEqualTo("203.0.113.9");
  }

  @Test
  void readsClientBehindTraefikAndCloudflare() {
    String header = "198.51.100.1, " + CLOUDFLARE_EDGE;

    assertThat(resolver.resolve(from(TRAEFIK_POD, header))).isEqualTo("198.51.100.1");
  }

  @Test
  void ignoresAddressesTheClientForgedLeftOfTheRealOne() {
    String header = "1.2.3.4, 198.51.100.1, " + CLOUDFLARE_EDGE;

    assertThat(resolver.resolve(from(TRAEFIK_POD, header))).isEqualTo("198.51.100.1");
  }

  @Test
  void readsDirectClientWhenTraefikWroteTheHeader() {
    // The load-test VM reaches the load balancer without Cloudflare: Traefik writes its address.
    assertThat(resolver.resolve(from(TRAEFIK_POD, "34.87.1.1"))).isEqualTo("34.87.1.1");
  }

  @Test
  void readsHeaderSplitAcrossSeveralLines() {
    assertThat(resolver.resolve(from(TRAEFIK_POD, "198.51.100.1", CLOUDFLARE_EDGE)))
        .isEqualTo("198.51.100.1");
  }

  @Test
  void keepsLastTrustedHopWhenHeaderIsMissingOrGarbage() {
    assertThat(resolver.resolve(from(TRAEFIK_POD))).isEqualTo(TRAEFIK_POD);
    assertThat(resolver.resolve(from(TRAEFIK_POD, "evil.example, " + CLOUDFLARE_EDGE)))
        .isEqualTo(CLOUDFLARE_EDGE);
  }

  @Test
  void trustsNoOneWhenListIsEmpty() {
    ClientIpResolver none = new ClientIpResolver(List.of("", " "));

    assertThat(none.resolve(from(TRAEFIK_POD, "198.51.100.1"))).isEqualTo(TRAEFIK_POD);
  }

  @Test
  void matchesIpv6RangesAndSingleAddresses() {
    ClientIpResolver ipv6 = new ClientIpResolver(List.of("2400:cb00::/32", "10.0.0.1"));

    assertThat(ipv6.resolve(from("10.0.0.1", "2001:db8::1, 2400:cb00:1::5")))
        .isEqualTo("2001:db8:0:0:0:0:0:1");
  }

  @Test
  void rejectsInvalidRange() {
    assertThatThrownBy(() -> new ClientIpResolver(List.of("10.0.0.0/40")))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(() -> new ClientIpResolver(List.of("proxy.local")))
        .isInstanceOf(IllegalArgumentException.class);
  }
}
