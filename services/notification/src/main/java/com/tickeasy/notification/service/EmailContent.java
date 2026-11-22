package com.tickeasy.notification.service;

/** Rendered email: subject, plain text fallback and HTML body. */
public record EmailContent(String subject, String text, String html) {}
