package com.tickeasy.identity.service;

import com.tickeasy.identity.model.dto.response.OrganizationLegalSnapshotResponse;
import com.tickeasy.identity.model.entity.Organization;
import com.tickeasy.identity.model.enums.OrganizationChangeType;
import com.tickeasy.identity.security.AesGcmEncryptionService;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.BiConsumer;
import java.util.function.Function;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/**
 * The legal and payout fields a change request may carry (account-authorization-business.md 3.5),
 * how they compare with the organization's current data and how an approval applies them.
 *
 * <p>Field names are those of {@code CreateOrganizationChangeRequest}. The payload stores the ID
 * card and bank account numbers encrypted under {@code idCardNumberEnc} and {@code
 * bankAccountNoEnc}, the same way the organization does. The tax code is never applied: a new legal
 * entity must register a new organization.
 */
@Component
@RequiredArgsConstructor
public class OrganizationLegalChangeFields {

  public static final String TAX_CODE = "taxCode";
  public static final String SUPPORTING_DOCUMENT_KEYS = "supportingDocumentKeys";
  public static final String REASON = "reason";

  private static final int MASKED_SUFFIX_LENGTH = 4;

  private static final List<Field> FIELDS =
      List.of(
          plain(
              "legalName",
              OrganizationChangeType.LEGAL_INFO,
              Organization::getLegalName,
              Organization::setLegalName),
          plain(
              "address",
              OrganizationChangeType.LEGAL_INFO,
              Organization::getAddress,
              Organization::setAddress),
          plain(
              "cityCode",
              OrganizationChangeType.LEGAL_INFO,
              Organization::getCityCode,
              Organization::setCityCode),
          plain(
              "businessLicenseKey",
              OrganizationChangeType.LEGAL_INFO,
              Organization::getBusinessLicenseKey,
              Organization::setBusinessLicenseKey),
          plain(
              "legalRepresentativeName",
              OrganizationChangeType.REPRESENTATIVE,
              Organization::getLegalRepresentativeName,
              Organization::setLegalRepresentativeName),
          encrypted(
              "idCardNumber",
              "idCardNumberEnc",
              OrganizationChangeType.REPRESENTATIVE,
              Organization::getIdCardNumberEnc,
              Organization::setIdCardNumberEnc),
          plain(
              "idCardFrontKey",
              OrganizationChangeType.REPRESENTATIVE,
              Organization::getIdCardFrontKey,
              Organization::setIdCardFrontKey),
          plain(
              "idCardBackKey",
              OrganizationChangeType.REPRESENTATIVE,
              Organization::getIdCardBackKey,
              Organization::setIdCardBackKey),
          plain(
              "bankCode",
              OrganizationChangeType.PAYOUT_ACCOUNT,
              Organization::getBankCode,
              Organization::setBankCode),
          plain(
              "bankName",
              OrganizationChangeType.PAYOUT_ACCOUNT,
              Organization::getBankName,
              Organization::setBankName),
          encrypted(
              "bankAccountNo",
              "bankAccountNoEnc",
              OrganizationChangeType.PAYOUT_ACCOUNT,
              Organization::getBankAccountNoEnc,
              Organization::setBankAccountNoEnc),
          plain(
              "bankAccountHolder",
              OrganizationChangeType.PAYOUT_ACCOUNT,
              Organization::getBankAccountHolder,
              Organization::setBankAccountHolder));

  /** Fields a reviewer may ask the representative to fix; the tax code is never editable. */
  public static final Set<String> SUPPLEMENTABLE_FIELDS = supplementableFields();

  private final AesGcmEncryptionService encryptionService;

  /** Names of the fields whose proposed value differs from the organization's, in field order. */
  public List<String> changedFields(Organization organization, Map<String, Object> payload) {
    List<String> changed = new ArrayList<>();
    for (Field field : FIELDS) {
      String proposed = text(payload, field.payloadKey());
      if (proposed == null) {
        continue;
      }
      String current = field.getter().apply(organization);
      boolean differs =
          field.encrypted()
              ? !Objects.equals(decrypt(proposed), decrypt(current))
              : !proposed.equals(current);
      if (differs) {
        changed.add(field.name());
      }
    }
    return changed;
  }

  /** True when the approval would change the account settlements are paid into. */
  public boolean touchesPayoutAccount(List<String> changedFields) {
    return typesOf(changedFields).contains(OrganizationChangeType.PAYOUT_ACCOUNT);
  }

  public OrganizationChangeType changeType(List<String> changedFields) {
    Set<OrganizationChangeType> types = typesOf(changedFields);
    if (types.isEmpty()) {
      return OrganizationChangeType.NONE;
    }
    return types.size() == 1 ? types.iterator().next() : OrganizationChangeType.COMBINED;
  }

  /** Copies every proposed value onto the organization; encrypted values are copied as stored. */
  public void apply(Organization organization, Map<String, Object> payload) {
    for (Field field : FIELDS) {
      String proposed = text(payload, field.payloadKey());
      if (proposed != null) {
        field.setter().accept(organization, proposed);
      }
    }
  }

  /** The organization's data as it is in effect now; numbers are masked. */
  public OrganizationLegalSnapshotResponse current(Organization organization) {
    return snapshot(organization, Map.of());
  }

  /** The organization's data after an approval; fields the request leaves out keep their value. */
  public OrganizationLegalSnapshotResponse proposed(
      Organization organization, Map<String, Object> payload) {
    return snapshot(organization, payload);
  }

  /** The proposed tax code, if the payload carries one; it must equal the organization's. */
  public String proposedTaxCode(Map<String, Object> payload) {
    return text(payload, TAX_CODE);
  }

  private OrganizationLegalSnapshotResponse snapshot(
      Organization organization, Map<String, Object> payload) {
    return new OrganizationLegalSnapshotResponse(
        valueOf("legalName", organization, payload),
        organization.getTaxCode(),
        valueOf("address", organization, payload),
        valueOf("cityCode", organization, payload),
        valueOf("legalRepresentativeName", organization, payload),
        mask(valueOf("idCardNumber", organization, payload)),
        valueOf("bankCode", organization, payload),
        valueOf("bankName", organization, payload),
        mask(valueOf("bankAccountNo", organization, payload)),
        valueOf("bankAccountHolder", organization, payload));
  }

  private String valueOf(String name, Organization organization, Map<String, Object> payload) {
    Field field = FIELDS.stream().filter(f -> f.name().equals(name)).findFirst().orElseThrow();
    String proposed = text(payload, field.payloadKey());
    return proposed != null ? proposed : field.getter().apply(organization);
  }

  private Set<OrganizationChangeType> typesOf(List<String> changedFields) {
    Set<OrganizationChangeType> types = EnumSet.noneOf(OrganizationChangeType.class);
    for (Field field : FIELDS) {
      if (changedFields.contains(field.name())) {
        types.add(field.type());
      }
    }
    return types;
  }

  private String decrypt(String value) {
    return value == null ? null : encryptionService.decrypt(value);
  }

  private String mask(String encrypted) {
    return encrypted == null
        ? null
        : encryptionService.mask(encryptionService.decrypt(encrypted), MASKED_SUFFIX_LENGTH);
  }

  /** Payload values written before this review flow may be any JSON type; blanks mean absent. */
  private static String text(Map<String, Object> payload, String key) {
    if (payload == null) {
      return null;
    }
    Object value = payload.get(key);
    if (value == null) {
      return null;
    }
    String text = value.toString().trim();
    return text.isEmpty() ? null : text;
  }

  private static Set<String> supplementableFields() {
    Set<String> names = new LinkedHashSet<>();
    for (Field field : FIELDS) {
      names.add(field.name());
    }
    names.add(SUPPORTING_DOCUMENT_KEYS);
    names.add(REASON);
    return Set.copyOf(names);
  }

  private static Field plain(
      String name,
      OrganizationChangeType type,
      Function<Organization, String> getter,
      BiConsumer<Organization, String> setter) {
    return new Field(name, name, type, false, getter, setter);
  }

  private static Field encrypted(
      String name,
      String payloadKey,
      OrganizationChangeType type,
      Function<Organization, String> getter,
      BiConsumer<Organization, String> setter) {
    return new Field(name, payloadKey, type, true, getter, setter);
  }

  private record Field(
      String name,
      String payloadKey,
      OrganizationChangeType type,
      boolean encrypted,
      Function<Organization, String> getter,
      BiConsumer<Organization, String> setter) {}
}
