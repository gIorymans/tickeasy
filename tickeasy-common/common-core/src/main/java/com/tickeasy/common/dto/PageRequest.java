package com.tickeasy.common.dto;

import jakarta.validation.constraints.Min;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class PageRequest {
    @Min(value = 0, message = "INVALID_PAGE_INDEX")
    private int page = 0;

    @Min(value = 1, message = "INVALID_PAGE_SIZE")
    private int size = 10;

    private String sortBy = "createdAt";
    private String sortDirection = "DESC";
}
