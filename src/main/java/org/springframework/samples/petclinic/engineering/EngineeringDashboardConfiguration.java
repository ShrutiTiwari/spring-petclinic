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

import java.nio.file.Path;
import java.util.Map;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.http.CacheControl;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * Development-only wiring for the Engineering Health Dashboard. Active only under the
 * {@code dev} profile, so production runs expose none of these mappings.
 * <p>
 * Paths are resolved against {@code petclinic.engineering.project-dir} (default: the
 * working directory, which is the project root for {@code spring-boot:run} and IDEs).
 */
@Configuration(proxyBeanMethods = false)
@Profile("dev")
class EngineeringDashboardConfiguration implements WebMvcConfigurer {

	static final String DASHBOARD_DIRECTORY = "src/dev/engineering-dashboard/";

	private final Path projectDir;

	EngineeringDashboardConfiguration(@Value("${petclinic.engineering.project-dir:.}") String projectDir) {
		this.projectDir = Path.of(projectDir).toAbsolutePath().normalize();
	}

	@Bean
	EvidenceArtifacts evidenceArtifacts() {
		return new EvidenceArtifacts(this.projectDir);
	}

	@Override
	public void addResourceHandlers(ResourceHandlerRegistry registry) {
		registry.addResourceHandler("/engineering-reports/ui/**")
			.addResourceLocations(location(DASHBOARD_DIRECTORY))
			.setCacheControl(CacheControl.noStore());
		for (Map.Entry<String, String> entry : EvidenceArtifacts.HTML_DIRECTORIES.entrySet()) {
			registry.addResourceHandler(entry.getValue() + "**")
				.addResourceLocations(location(entry.getKey()))
				.setCacheControl(CacheControl.noStore());
		}
	}

	@Override
	public void addInterceptors(InterceptorRegistry registry) {
		registry.addInterceptor(new LoopbackOnlyInterceptor())
			.addPathPatterns("/engineering-reports.html", "/engineering-reports/**");
	}

	private String location(String relativeDirectory) {
		return this.projectDir.resolve(relativeDirectory).toUri().toString();
	}

}
