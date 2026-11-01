package com.tickeasy.identity.service;

import com.tickeasy.identity.model.dto.request.ChangePasswordRequest;
import com.tickeasy.identity.model.dto.request.UpdateAccountRequest;
import com.tickeasy.identity.model.dto.response.AccountResponse;
import com.tickeasy.identity.model.dto.response.AvatarResponse;
import com.tickeasy.identity.model.dto.response.DeleteAvatarResponse;
import com.tickeasy.identity.model.dto.response.PasswordUpdatedResponse;
import com.tickeasy.identity.model.dto.response.ProfileResponse;
import java.util.UUID;
import org.springframework.web.multipart.MultipartFile;

/** Manages the authenticated account's identity, profile, avatar, and password. */
public interface AccountProfileService {

  /** Returns the current account with its active role and membership context. */
  AccountResponse getAccount(UUID accountId);

  /** Applies the fields present in a partial account update. */
  AccountResponse updateAccount(UUID accountId, UpdateAccountRequest request);

  /** Returns the checkout prefill profile for the current account. */
  ProfileResponse getProfile(UUID accountId);

  /** Applies the fields present in a partial checkout profile update. */
  ProfileResponse updateProfile(UUID accountId, UpdateAccountRequest request);

  /** Replaces the current avatar with a validated multipart image. */
  AvatarResponse replaceAvatar(UUID accountId, MultipartFile file);

  /** Removes the current avatar when one exists. */
  DeleteAvatarResponse deleteAvatar(UUID accountId);

  /** Changes an existing password or sets one for an OAuth-only account. */
  PasswordUpdatedResponse changePassword(UUID accountId, ChangePasswordRequest request);
}
