package com.tickeasy.analytics.model.dto.parameter;

import java.util.Map;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class UpdateSystemParameterValuesRequest {

  private Map<String, Integer> values;
}
