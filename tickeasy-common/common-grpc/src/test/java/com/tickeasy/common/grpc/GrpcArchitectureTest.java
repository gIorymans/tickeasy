package com.tickeasy.common.grpc;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.classes;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;

import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.junit.AnalyzeClasses;
import com.tngtech.archunit.junit.ArchTest;
import com.tngtech.archunit.lang.ArchRule;
import io.grpc.stub.AbstractStub;

@AnalyzeClasses(packages = "com.tickeasy", importOptions = ImportOption.DoNotIncludeTests.class)
public class GrpcArchitectureTest {

  @ArchTest
  public static final ArchRule enforce_grpc_adapter_usage =
      classes()
          .that()
          .haveNameNotMatching(".*Stub") // Ignore the generated stubs themselves
          .and()
          .haveNameNotMatching(".*Grpc") // Ignore the generated Grpc classes
          .and()
          .dependOnClassesThat()
          .isAssignableTo(AbstractStub.class)
          .should()
          .beAssignableTo(BaseGrpcClient.class)
          .because(
              "Lỗi Kiến Trúc: Bất kỳ class nào gọi gRPC Stub đều PHẢI kế thừa BaseGrpcClient để đảm bảo bắt lỗi StatusRuntimeException.");

  @ArchTest
  public static final ArchRule no_grpc_in_service_layer =
      noClasses()
          .that()
          .resideInAPackage("..service..")
          .should()
          .dependOnClassesThat()
          .resideInAPackage("io.grpc..")
          .because(
              "Lỗi Kiến Trúc: Tầng Service không được dính dáng tới gRPC, hãy bọc lại trong Adapter!");
}
