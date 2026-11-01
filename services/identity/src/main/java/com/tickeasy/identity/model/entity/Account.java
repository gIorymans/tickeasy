package com.tickeasy.identity.model.entity;

import com.tickeasy.common.model.BaseEntity;
import com.tickeasy.identity.model.enums.AccountStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.time.Instant;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "accounts")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Account extends BaseEntity {

  @Column(name = "email", nullable = false, unique = true)
  private String email;

  @Column(name = "password_hash")
  private String passwordHash;

  @Column(name = "google_id", unique = true)
  private String googleId;

  @Column(name = "display_name")
  private String displayName;

  @Column(name = "full_name")
  private String fullName;

  @Column(name = "phone")
  private String phone;

  @Column(name = "avatar_key")
  private String avatarKey;

  @Enumerated(EnumType.STRING)
  @Column(name = "status", nullable = false)
  @Builder.Default
  private AccountStatus status = AccountStatus.ACTIVE;

  @Column(name = "terms_accepted_at")
  private Instant termsAcceptedAt;

  @Column(name = "terms_version")
  private String termsVersion;

  @Column(name = "deleted_at")
  private Instant deletedAt;
}
