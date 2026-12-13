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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.util.FileSystemUtils;

/**
 * Verifies that the dashboard exists only under the {@code dev} profile, only for
 * loopback clients, and only for allow-listed files. Uses a temporary project directory
 * so the real build reports are never read or modified.
 */
class EngineeringDashboardTests {

	private static final Path PROJECT = createProject();

	private static final RequestPostProcessor REMOTE_CLIENT = request -> {
		request.setRemoteAddr("192.0.2.10");
		return request;
	};

	@AfterAll
	static void cleanUp() throws IOException {
		FileSystemUtils.deleteRecursively(PROJECT);
	}

	@Nested
	@SpringBootTest
	@AutoConfigureMockMvc
	@ActiveProfiles("dev")
	class WithDevProfile {

		@DynamicPropertySource
		static void projectDir(DynamicPropertyRegistry registry) {
			registry.add("petclinic.engineering.project-dir", PROJECT::toString);
		}

		@Autowired
		MockMvc mvc;

		@Test
		void servesDashboardPageToLoopbackClients() throws Exception {
			this.mvc.perform(get("/engineering-reports.html"))
				.andExpect(status().isOk())
				.andExpect(content().string("<!DOCTYPE html><title>dashboard</title>"))
				.andExpect(header().string("Cache-Control", "no-store"));
		}

		@Test
		void servesDashboardAssets() throws Exception {
			this.mvc.perform(get("/engineering-reports/ui/js/main.js")).andExpect(status().isOk());
		}

		@Test
		void describesAvailableAndMissingArtifacts() throws Exception {
			this.mvc.perform(get("/engineering-reports/api/manifest"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.testReports.directory").value("target/surefire-reports"))
				.andExpect(jsonPath("$.testReports.files[0].name").value("TEST-com.example.SampleTests.xml"))
				.andExpect(jsonPath("$.sources.test[0].className").value("com.example.SampleTests"))
				.andExpect(jsonPath("$.sources.test[0].lastModified").exists())
				.andExpect(jsonPath("$.artifacts[?(@.id == 'jacoco-xml')].available").value(true))
				.andExpect(jsonPath("$.artifacts[?(@.id == 'sbom-json')].available").value(false));
		}

		@Test
		void servesAllowListedEvidenceWithLastModified() throws Exception {
			this.mvc.perform(get("/engineering-reports/api/artifacts/jacoco-xml"))
				.andExpect(status().isOk())
				.andExpect(header().exists("Last-Modified"));
			this.mvc.perform(get("/engineering-reports/api/test-reports/TEST-com.example.SampleTests.xml"))
				.andExpect(status().isOk());
			this.mvc.perform(get("/engineering-reports/api/sources/test/com.example.SampleTests"))
				.andExpect(status().isOk());
			this.mvc.perform(get("/engineering-reports/site/jacoco/index.html")).andExpect(status().isOk());
		}

		@Test
		void rejectsUnknownOrEscapingRequests() throws Exception {
			this.mvc.perform(get("/engineering-reports/api/artifacts/secret")).andExpect(status().isNotFound());
			this.mvc.perform(get("/engineering-reports/api/test-reports/secret.txt")).andExpect(status().isNotFound());
			this.mvc.perform(get("/engineering-reports/api/sources/test/..%2F..%2Fsecret"))
				.andExpect(status().is4xxClientError());
			this.mvc.perform(get("/engineering-reports/site/../../secret.txt")).andExpect(status().is4xxClientError());
		}

		@Test
		void rejectsNonLoopbackClients() throws Exception {
			this.mvc.perform(get("/engineering-reports.html").with(REMOTE_CLIENT)).andExpect(status().isForbidden());
			this.mvc.perform(get("/engineering-reports/api/manifest").with(REMOTE_CLIENT))
				.andExpect(status().isForbidden());
			this.mvc.perform(get("/engineering-reports/site/jacoco/index.html").with(REMOTE_CLIENT))
				.andExpect(status().isForbidden());
		}

		@Test
		void leavesExistingPagesUnchanged() throws Exception {
			this.mvc.perform(get("/")).andExpect(status().isOk());
		}

	}

	@Nested
	@SpringBootTest
	@AutoConfigureMockMvc
	class WithoutDevProfile {

		@Autowired
		MockMvc mvc;

		@Test
		void exposesNothing() throws Exception {
			this.mvc.perform(get("/engineering-reports.html")).andExpect(status().isNotFound());
			this.mvc.perform(get("/engineering-reports/api/manifest")).andExpect(status().isNotFound());
			this.mvc.perform(get("/engineering-reports/site/jacoco/index.html")).andExpect(status().isNotFound());
		}

	}

	@Test
	void loopbackDetectionAcceptsOnlyLoopbackLiterals() {
		assertThat(LoopbackOnlyInterceptor.isLoopback("127.0.0.1")).isTrue();
		assertThat(LoopbackOnlyInterceptor.isLoopback("0:0:0:0:0:0:0:1")).isTrue();
		assertThat(LoopbackOnlyInterceptor.isLoopback("::1")).isTrue();
		assertThat(LoopbackOnlyInterceptor.isLoopback("192.0.2.10")).isFalse();
		assertThat(LoopbackOnlyInterceptor.isLoopback("localhost")).as("names are never resolved").isFalse();
		assertThat(LoopbackOnlyInterceptor.isLoopback(null)).isFalse();
	}

	private static Path createProject() {
		try {
			Path project = Files.createTempDirectory("engineering-dashboard");
			write(project, "src/dev/engineering-dashboard/engineering-reports.html",
					"<!DOCTYPE html><title>dashboard</title>");
			write(project, "src/dev/engineering-dashboard/js/main.js", "export {};");
			write(project, "target/site/jacoco/jacoco.xml", "<report/>");
			write(project, "target/site/jacoco/index.html", "<html/>");
			write(project, "target/surefire-reports/TEST-com.example.SampleTests.xml", "<testsuite/>");
			write(project, "src/test/java/com/example/SampleTests.java", "class SampleTests {}");
			write(project, "secret.txt", "must never be served");
			return project;
		}
		catch (IOException ex) {
			throw new UncheckedIOException(ex);
		}
	}

	private static void write(Path project, String relative, String content) throws IOException {
		Path file = project.resolve(relative);
		Files.createDirectories(file.getParent());
		Files.writeString(file, content);
	}

}
