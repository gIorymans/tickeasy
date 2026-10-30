package com.tickeasy.common.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * A string must equal the name of a constant of {@link #enumClass()}; {@code null} is valid so pair
 * it with {@code @NotNull} for required values. {@code message} must be an ErrorCode name.
 */
@Documented
@Constraint(validatedBy = ValidEnumValidator.class)
@Target({ElementType.FIELD, ElementType.PARAMETER})
@Retention(RetentionPolicy.RUNTIME)
public @interface ValidEnum {
  Class<? extends Enum<?>> enumClass();

  String message();

  Class<?>[] groups() default {};

  Class<? extends Payload>[] payload() default {};
}
