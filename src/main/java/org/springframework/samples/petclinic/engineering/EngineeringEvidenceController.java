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

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

import org.springframework.context.annotation.Profile;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.samples.petclinic.engineering.EvidenceArtifacts.ResolvedFile;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

/**
 * Read-only evidence adapter for the Engineering Health Dashboard. It answers only "which
 * allow-listed artifacts exist, how fresh are they, and what are their bytes". It
 * performs no parsing and no assessment, and it never triggers report generation.
 */
@RestController
@Profile("dev")
class EngineeringEvidenceController {

	private final EvidenceArtifacts artifacts;

	EngineeringEvidenceController(EvidenceArtifacts artifacts) {
		this.artifacts = artifacts;
	}

	@GetMapping("/engineering-reports.html")
	ResponseEntity<Resource> dashboard() {
		Path page = this.artifacts.projectDir()
			.resolve(EngineeringDashboardConfiguration.DASHBOARD_DIRECTORY)
			.resolve("engineering-reports.html");
		return serve(Optional.of(new ResolvedFile(page, MediaType.TEXT_HTML_VALUE)));
	}

	@GetMapping("/engineering-reports/api/manifest")
	ResponseEntity<Map<String, Object>> manifest() {
		Map<String, Object> body = new LinkedHashMap<>();
		body.put("generatedAt", Instant.now().toString());
		body.put("artifacts", this.artifacts.artifacts());
		body.put("testReports", this.artifacts.testReports());
		body.put("sources", this.artifacts.sources());
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
	}

	@GetMapping("/engineering-reports/api/artifacts/{id}")
	ResponseEntity<Resource> artifact(@PathVariable String id) {
		return serve(this.artifacts.artifact(id));
	}

	@GetMapping("/engineering-reports/api/test-reports/{fileName:.+}")
	ResponseEntity<Resource> testReport(@PathVariable String fileName) {
		return serve(this.artifacts.testReport(fileName));
	}

	@GetMapping("/engineering-reports/api/sources/{root}/{className:.+}")
	ResponseEntity<Resource> source(@PathVariable String root, @PathVariable String className) {
		return serve(this.artifacts.source(root, className));
	}

	private ResponseEntity<Resource> serve(Optional<ResolvedFile> resolved) {
		if (resolved.isEmpty() || !Files.isRegularFile(resolved.get().path())) {
			return ResponseEntity.notFound().build();
		}
		ResolvedFile file = resolved.get();
		ResponseEntity.BodyBuilder response = ResponseEntity.ok()
			.cacheControl(CacheControl.noStore())
			.contentType(MediaType.parseMediaType(file.mediaType() + ";charset=UTF-8"));
		try {
			response.lastModified(Files.getLastModifiedTime(file.path()).toMillis());
		}
		catch (IOException ex) {
			// Freshness is reported as unknown by the dashboard when this header is
			// absent.
		}
		return response.body(new FileSystemResource(file.path()));
	}

}
