package com.tickeasy.identity.model.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "permissions")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Permission {

  /** Permission code is the primary key, e.g. EVENT_CREATE, TICKET_SCAN. */
  @Id
  @Column(name = "code", nullable = false)
  private String code;

  @Column(name = "module", nullable = false)
  private String module;

  @Column(name = "description", nullable = false)
  private String description;
}
