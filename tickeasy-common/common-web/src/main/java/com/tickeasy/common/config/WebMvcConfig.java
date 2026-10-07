package com.tickeasy.common.config;

import com.tickeasy.common.interceptor.HeaderAuthInterceptor;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class WebMvcConfig implements WebMvcConfigurer {

    private final HeaderAuthInterceptor headerAuthInterceptor;

    public WebMvcConfig(HeaderAuthInterceptor headerAuthInterceptor) {
        this.headerAuthInterceptor = headerAuthInterceptor;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(headerAuthInterceptor)
                .addPathPatterns("/**");
    }
}
