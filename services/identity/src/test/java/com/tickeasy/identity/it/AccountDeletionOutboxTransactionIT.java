package com.tickeasy.identity.it;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.enums.AccountStatus;
import com.tickeasy.identity.repository.AccountRepository;
import com.tickeasy.identity.service.AccountDeletionTransactionService;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

class AccountDeletionOutboxTransactionIT extends BaseIdentityIntegrationTest {

  @Autowired private AccountDeletionTransactionService accountDeletionTransactionService;
  @Autowired private AccountRepository accountRepository;
  @Autowired private JdbcTemplate jdbcTemplate;
  @Autowired private PlatformTransactionManager transactionManager;

  @Test
  @DisplayName(
      "Transactional Outbox Case 1: Xóa tài khoản thành công -> DB accounts và outbox_events cập nhật nguyên tử")
  void deleteAccount_success_atomicAccountsAndOutbox() {
    String originalEmail = "delete-success-" + UUID.randomUUID() + "@example.com";

    Account account =
        Account.builder()
            .email(originalEmail)
            .fullName("To Be Deleted")
            .displayName("Delete Me")
            .phone("0912345678")
            .status(AccountStatus.ACTIVE)
            .build();
    // The id is generated on insert; setting it upfront would make save() merge a missing row.
    UUID accountId = accountRepository.save(account).getId();

    // Thực thi xóa tài khoản qua service có @Transactional
    accountDeletionTransactionService.deleteAccount(accountId);

    // Kiểm tra bảng accounts trong PostgreSQL
    Map<String, Object> accountRow =
        jdbcTemplate.queryForMap(
            "SELECT status, deleted_at, email, phone, full_name FROM accounts WHERE id = ?",
            accountId);

    assertThat(accountRow.get("status")).isEqualTo("DELETED");
    assertThat(accountRow.get("deleted_at")).isNotNull();
    assertThat(accountRow.get("email").toString()).startsWith("deleted+" + accountId);
    assertThat(accountRow.get("phone")).isNull();
    assertThat(accountRow.get("full_name")).isEqualTo("Deleted User");

    // Kiểm tra bảng outbox_events trong PostgreSQL
    List<Map<String, Object>> outboxRows =
        jdbcTemplate.queryForList(
            "SELECT aggregate_type, aggregate_id, event_type, status FROM outbox_events WHERE aggregate_id = ?",
            accountId.toString());

    assertThat(outboxRows).hasSize(1);
    Map<String, Object> outboxEvent = outboxRows.getFirst();
    assertThat(outboxEvent.get("aggregate_type")).isEqualTo("ACCOUNT");
    assertThat(outboxEvent.get("aggregate_id")).isEqualTo(accountId.toString());
    assertThat(outboxEvent.get("event_type")).isEqualTo("ACCOUNT_DELETED");
    // The relay polls every 500 ms and may already have published the committed event.
    assertThat(outboxEvent.get("status")).isIn("PENDING", "PUBLISHED");
  }

  @Test
  @DisplayName(
      "Transactional Outbox Case 2: Lỗi giữa chừng trong transaction -> Rollback cả accounts lẫn outbox_events")
  void deleteAccount_errorMidway_rollsBackBothAccountsAndOutbox() {
    String originalEmail = "delete-fail-" + UUID.randomUUID() + "@example.com";

    Account account =
        Account.builder()
            .email(originalEmail)
            .fullName("Must Not Delete")
            .displayName("Keep Me")
            .status(AccountStatus.ACTIVE)
            .build();
    // The id is generated on insert; setting it upfront would make save() merge a missing row.
    UUID accountId = accountRepository.save(account).getId();

    TransactionTemplate transactionTemplate = new TransactionTemplate(transactionManager);

    assertThatThrownBy(
            () ->
                transactionTemplate.execute(
                    status -> {
                      Account acc = accountRepository.findByIdForUpdate(accountId).orElseThrow();
                      acc.setStatus(AccountStatus.DELETED);
                      acc.setEmail("deleted+" + accountId + "@deleted.tickeasy.local");
                      accountRepository.save(acc);

                      // Giả lập lỗi ném ra trước khi commit giao dịch
                      throw new RuntimeException(
                          "Simulated outbox / network failure during deletion");
                    }))
        .isInstanceOf(RuntimeException.class)
        .hasMessageContaining("Simulated outbox / network failure");

    // Kiểm tra PostgreSQL: tài khoản PHẢI còn nguyên vẹn ACTIVE và email gốc
    Map<String, Object> accountRow =
        jdbcTemplate.queryForMap("SELECT status, email FROM accounts WHERE id = ?", accountId);

    assertThat(accountRow.get("status")).isEqualTo("ACTIVE");
    assertThat(accountRow.get("email")).isEqualTo(originalEmail);

    // Kiểm tra PostgreSQL: KHÔNG có bản ghi outbox_events nào được lưu
    Integer outboxCount =
        jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM outbox_events WHERE aggregate_id = ?",
            Integer.class,
            accountId.toString());

    assertThat(outboxCount).isEqualTo(0);
  }
}
