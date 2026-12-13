/*
 * Copyright 2012-2025 the original author or authors.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *      https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
package org.springframework.samples.petclinic.engineering;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.samples.petclinic.engineering.EvidenceArtifacts.ArtifactStatus;

/**
 * Verifies the evidence allow-list: only known artifacts resolve, Maven locations win
 * over Gradle ones, and no client-supplied value can escape the allowed directories.
 */
class EvidenceArtifactsTests {

	@TempDir
	Path project;

	private EvidenceArtifacts artifacts;

	@BeforeEach
	void setUp() throws IOException {
		write("target/site/jacoco/jacoco.xml", "<report/>");
		write("build/reports/jacoco/test/jacocoTestReport.xml", "<gradle/>");
		write("target/reports/surefire.html", "<html/>");
		write("target/surefire-reports/TEST-com.example.SampleTests.xml", "<testsuite/>");
		write("target/surefire-reports/not-a-report.txt", "ignored");
		write("src/test/java/com/example/SampleTests.java", "class SampleTests {}");
		write("secret.txt", "must never be served");
		this.artifacts = new EvidenceArtifacts(this.project);
	}

	@Test
	void reportsAvailabilityAndPrefersMavenLocation() {
		ArtifactStatus jacoco = status("jacoco-xml");
		assertThat(jacoco.available()).isTrue();
		assertThat(jacoco.path()).isEqualTo("target/site/jacoco/jacoco.xml");
		assertThat(jacoco.url()).isEqualTo("/engineering-reports/api/artifacts/jacoco-xml");
		assertThat(jacoco.lastModified()).isNotNull();

		ArtifactStatus sbom = status("sbom-json");
		assertThat(sbom.available()).isFalse();
		assertThat(sbom.url()).isNull();
		assertThat(sbom.candidates()).contains("target/bom.json");
	}

	@Test
	void mapsHtmlReportsToStaticUrls() {
		assertThat(status("surefire-html").url()).isEqualTo("/engineering-reports/reports/surefire.html");
	}

	@Test
	void neverExposesAbsolutePaths() {
		assertThat(this.artifacts.artifacts()).allSatisfy(status -> {
			if (status.path() != null) {
				assertThat(Path.of(status.path()).isAbsolute()).isFalse();
			}
		});
	}

	@Test
	void resolvesOnlyAllowListedDataArtifacts() {
		assertThat(this.artifacts.artifact("jacoco-xml")).isPresent();
		assertThat(this.artifacts.artifact("surefire-html")).as("HTML is served statically, not by id").isEmpty();
		assertThat(this.artifacts.artifact("../secret.txt")).isEmpty();
		assertThat(this.artifacts.artifact("unknown")).isEmpty();
	}

	@Test
	void listsAndResolvesOnlyTestReportFiles() {
		assertThat(this.artifacts.testReports().directory()).isEqualTo("target/surefire-reports");
		assertThat(this.artifacts.testReports().files()).extracting("name")
			.containsExactly("TEST-com.example.SampleTests.xml");
		assertThat(this.artifacts.testReport("TEST-com.example.SampleTests.xml")).isPresent();
		assertThat(this.artifacts.testReport("not-a-report.txt")).isEmpty();
		assertThat(this.artifacts.testReport("TEST-../../secret.xml")).isEmpty();
		assertThat(this.artifacts.testReport("../secret.txt")).isEmpty();
	}

	@Test
	void resolvesSourcesByClassNameOnly() {
		assertThat(this.artifacts.source("test", "com.example.SampleTests")).isPresent();
		assertThat(this.artifacts.source("test", "com.example.SampleTests$Nested")).isPresent();
		assertThat(this.artifacts.source("test", "com.example.Missing")).isEmpty();
		assertThat(this.artifacts.source("test", "../../secret")).isEmpty();
		assertThat(this.artifacts.source("test", "com/example/SampleTests")).isEmpty();
		assertThat(this.artifacts.source("resources", "com.example.SampleTests")).isEmpty();
	}

	@Test
	void listsSourcesByClassNameWithModificationTimes() throws IOException {
		write("src/main/java/com/example/Sample.java", "class Sample {}");
		write("src/main/java/com/example/package-info.java", "package com.example;");
		assertThat(this.artifacts.sources()).containsOnlyKeys("main", "test");
		assertThat(this.artifacts.sources().get("main")).extracting("className").containsExactly("com.example.Sample");
		assertThat(this.artifacts.sources().get("test")).extracting("className")
			.containsExactly("com.example.SampleTests");
		assertThat(this.artifacts.sources().get("test").get(0).lastModified()).isNotNull();
	}

	private ArtifactStatus status(String id) {
		return this.artifacts.artifacts().stream().filter(s -> s.id().equals(id)).findFirst().orElseThrow();
	}

	private void write(String relative, String content) throws IOException {
		Path file = this.project.resolve(relative);
		Files.createDirectories(file.getParent());
		Files.writeString(file, content);
	}

}
