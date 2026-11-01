package com.tickeasy.common.validation;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import java.util.Arrays;

/** Validator of {@link ValidEnum}. */
public class ValidEnumValidator implements ConstraintValidator<ValidEnum, String> {
  private Enum<?>[] constants;

  @Override
  public void initialize(ValidEnum annotation) {
    constants = annotation.enumClass().getEnumConstants();
  }

  @Override
  public boolean isValid(String value, ConstraintValidatorContext context) {
    return value == null || Arrays.stream(constants).anyMatch(c -> c.name().equals(value));
  }
}
