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
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;
import java.util.stream.Stream;

/**
 * Fixed allow-list of existing build artifacts that the Engineering Health Dashboard may
 * read. Each artifact has candidate locations relative to the project directory (Maven
 * first, then Gradle); the first existing candidate is used. No path supplied by a client
 * is ever resolved directly: clients refer to artifacts by identifier, to test reports by
 * a strictly validated file name and to source files by class name.
 */
public class EvidenceArtifacts {

	private static final Pattern SUREFIRE_FILE = Pattern.compile("TEST-[A-Za-z0-9_.$-]+\\.xml");

	private static final Pattern CLASS_NAME = Pattern.compile("[A-Za-z_$][A-Za-z0-9_$]*(\\.[A-Za-z_$][A-Za-z0-9_$]*)*");

	private static final List<String> SUREFIRE_DIRECTORIES = List.of("target/surefire-reports",
			"build/test-results/test");

	private static final Map<String, String> SOURCE_ROOTS = Map.of("test", "src/test/java", "main", "src/main/java");

	/**
	 * URL prefixes under which the dashboard configuration publishes HTML report
	 * directories. Keys are project-relative directories.
	 */
	static final Map<String, String> HTML_DIRECTORIES = Map.of("target/site/", "/engineering-reports/site/",
			"target/reports/", "/engineering-reports/reports/", "build/reports/", "/engineering-reports/gradle/");

	private final Path projectDir;

	private final Map<String, ArtifactDefinition> definitions = new LinkedHashMap<>();

	public EvidenceArtifacts(Path projectDir) {
		this.projectDir = projectDir.toAbsolutePath().normalize();
		// Machine-readable evidence (served by id through the evidence API).
		data("jacoco-xml", "JaCoCo XML", "application/xml", "target/site/jacoco/jacoco.xml",
				"build/reports/jacoco/test/jacocoTestReport.xml");
		data("jacoco-csv", "JaCoCo CSV", "text/csv", "target/site/jacoco/jacoco.csv",
				"build/reports/jacoco/test/jacocoTestReport.csv");
		data("checkstyle-xml", "Checkstyle result XML", "application/xml", "target/checkstyle-result.xml",
				"build/reports/checkstyle/main.xml");
		data("checkstyle-ruleset", "Checkstyle ruleset used by the report", "application/xml",
				"target/checkstyle-checker.xml");
		data("sbom-json", "CycloneDX SBOM (JSON)", "application/json", "target/bom.json",
				"build/reports/cyclonedx/bom.json");
		data("sbom-xml", "CycloneDX SBOM (XML)", "application/xml", "target/bom.xml",
				"build/reports/cyclonedx/bom.xml");
		data("git-properties", "git.properties", "text/plain", "target/classes/git.properties",
				"build/resources/main/git.properties");
		data("build-info", "build-info.properties", "text/plain", "target/classes/META-INF/build-info.properties",
				"build/resources/main/META-INF/build-info.properties");
		data("pom", "Maven build file", "application/xml", "pom.xml");
		data("gradle-build", "Gradle build file", "text/plain", "build.gradle");
		data("application-properties", "Application properties", "text/plain",
				"src/main/resources/application.properties");
		data("docker-compose", "Docker Compose file", "text/plain", "docker-compose.yml");
		data("metrics-catalogue", "Engineering metrics catalogue", "text/markdown",
				"docs/engineering/engineering-metrics-catalog.md");
		data("assessment-policy", "Engineering assessment policy", "text/markdown",
				"docs/engineering/engineering-assessment-policy.md");
		// Human-readable HTML reports (served through static resource mappings).
		html("jacoco-html", "JaCoCo HTML report", "target/site/jacoco/index.html",
				"build/reports/jacoco/test/html/index.html");
		html("surefire-html", "Surefire HTML report", "target/reports/surefire.html",
				"build/reports/tests/test/index.html");
		html("checkstyle-html", "Checkstyle HTML report", "target/reports/checkstyle.html",
				"build/reports/checkstyle/main.html");
		html("site-index", "Maven Site", "target/site/index.html");
		html("dependencies-html", "Maven dependencies report", "target/site/dependencies.html");
		html("dependency-management-html", "Maven dependency management report",
				"target/site/dependency-management.html");
		html("plugins-html", "Maven plugins report", "target/site/plugins.html");
	}

	private void data(String id, String label, String mediaType, String... candidates) {
		this.definitions.put(id, new ArtifactDefinition(id, label, "data", mediaType, List.of(candidates)));
	}

	private void html(String id, String label, String... candidates) {
		this.definitions.put(id, new ArtifactDefinition(id, label, "html", "text/html", List.of(candidates)));
	}

	public Path projectDir() {
		return this.projectDir;
	}

	/**
	 * Describe every allow-listed artifact, whether or not it currently exists.
	 */
	public List<ArtifactStatus> artifacts() {
		List<ArtifactStatus> result = new ArrayList<>();
		for (ArtifactDefinition definition : this.definitions.values()) {
			Optional<String> found = definition.candidates().stream().filter(this::isRegularFile).findFirst();
			if (found.isEmpty()) {
				result.add(new ArtifactStatus(definition.id(), definition.label(), definition.kind(), false, null, null,
						null, null, definition.candidates()));
				continue;
			}
			String relative = found.get();
			Path file = this.projectDir.resolve(relative);
			result.add(new ArtifactStatus(definition.id(), definition.label(), definition.kind(), true, relative,
					urlFor(definition, relative), lastModified(file), size(file), definition.candidates()));
		}
		return result;
	}

	/**
	 * Resolve a machine-readable artifact by identifier.
	 */
	public Optional<ResolvedFile> artifact(String id) {
		ArtifactDefinition definition = this.definitions.get(id);
		if (definition == null || !"data".equals(definition.kind())) {
			return Optional.empty();
		}
		return definition.candidates()
			.stream()
			.filter(this::isRegularFile)
			.findFirst()
			.map(relative -> new ResolvedFile(this.projectDir.resolve(relative), definition.mediaType()));
	}

	/**
	 * The test report directory in use (Maven preferred) and the report files in it.
	 */
	public TestReports testReports() {
		for (String directory : SUREFIRE_DIRECTORIES) {
			Path dir = this.projectDir.resolve(directory);
			if (Files.isDirectory(dir)) {
				try (Stream<Path> files = Files.list(dir)) {
					List<ReportFile> reports = files
						.filter(file -> SUREFIRE_FILE.matcher(file.getFileName().toString()).matches())
						.filter(Files::isRegularFile)
						.sorted()
						.map(file -> new ReportFile(file.getFileName().toString(),
								"/engineering-reports/api/test-reports/" + file.getFileName(), lastModified(file),
								size(file)))
						.toList();
					return new TestReports(directory, reports);
				}
				catch (IOException ex) {
					throw new UncheckedIOException(ex);
				}
			}
		}
		return new TestReports(null, List.of());
	}

	/**
	 * Resolve one test report file by name within the active test report directory.
	 */
	public Optional<ResolvedFile> testReport(String fileName) {
		if (fileName == null || !SUREFIRE_FILE.matcher(fileName).matches()) {
			return Optional.empty();
		}
		String directory = testReports().directory();
		if (directory == null) {
			return Optional.empty();
		}
		return contained(this.projectDir.resolve(directory), fileName)
			.map(file -> new ResolvedFile(file, "application/xml"));
	}

	/**
	 * Resolve a Java source file by fully qualified class name within an allow-listed
	 * source root ({@code main} or {@code test}). Nested class names are mapped to their
	 * top-level source file.
	 */
	public Optional<ResolvedFile> source(String root, String className) {
		String rootDirectory = SOURCE_ROOTS.get(root);
		if (rootDirectory == null || className == null || !CLASS_NAME.matcher(className).matches()) {
			return Optional.empty();
		}
		String topLevel = className.contains("$") ? className.substring(0, className.indexOf('$')) : className;
		String relative = topLevel.replace('.', '/') + ".java";
		return contained(this.projectDir.resolve(rootDirectory), relative)
			.map(file -> new ResolvedFile(file, "text/plain"));
	}

	/**
	 * Names and modification times of the Java sources in each allow-listed root. Build
	 * reports record only a commit, so this is how the dashboard detects uncommitted
	 * changes and classes added after a report was written.
	 */
	public Map<String, List<SourceFile>> sources() {
		Map<String, List<SourceFile>> result = new LinkedHashMap<>();
		for (String root : List.of("main", "test")) {
			Path directory = this.projectDir.resolve(SOURCE_ROOTS.get(root));
			result.put(root, Files.isDirectory(directory) ? sourceFiles(directory) : List.of());
		}
		return result;
	}

	private static List<SourceFile> sourceFiles(Path directory) {
		try (Stream<Path> files = Files.walk(directory)) {
			return files.filter(file -> file.getFileName().toString().endsWith(".java"))
				.filter(Files::isRegularFile)
				.map(file -> new SourceFile(className(directory, file), lastModified(file)))
				.filter(source -> CLASS_NAME.matcher(source.className()).matches())
				.sorted(Comparator.comparing(SourceFile::className))
				.toList();
		}
		catch (IOException ex) {
			throw new UncheckedIOException(ex);
		}
	}

	private static String className(Path directory, Path file) {
		String relative = directory.relativize(file).toString();
		return relative.substring(0, relative.length() - ".java".length())
			.replace(file.getFileSystem().getSeparator(), ".");
	}

	private Optional<Path> contained(Path root, String relative) {
		Path normalizedRoot = root.toAbsolutePath().normalize();
		Path candidate = normalizedRoot.resolve(relative).normalize();
		if (!candidate.startsWith(normalizedRoot) || !Files.isRegularFile(candidate)) {
			return Optional.empty();
		}
		return Optional.of(candidate);
	}

	private boolean isRegularFile(String relative) {
		return contained(this.projectDir, relative).isPresent();
	}

	private static String urlFor(ArtifactDefinition definition, String relative) {
		if ("data".equals(definition.kind())) {
			return "/engineering-reports/api/artifacts/" + definition.id();
		}
		return HTML_DIRECTORIES.entrySet()
			.stream()
			.filter(entry -> relative.startsWith(entry.getKey()))
			.findFirst()
			.map(entry -> entry.getValue() + relative.substring(entry.getKey().length()))
			.orElse(null);
	}

	private static String lastModified(Path file) {
		try {
			return Instant.ofEpochMilli(Files.getLastModifiedTime(file).toMillis()).toString();
		}
		catch (IOException ex) {
			return null;
		}
	}

	private static Long size(Path file) {
		try {
			return Files.size(file);
		}
		catch (IOException ex) {
			return null;
		}
	}

	record ArtifactDefinition(String id, String label, String kind, String mediaType, List<String> candidates) {
	}

	/**
	 * Availability and freshness of one allow-listed artifact. Paths are relative to the
	 * project directory; absolute paths are never exposed.
	 */
	public record ArtifactStatus(String id, String label, String kind, boolean available, String path, String url,
			String lastModified, Long sizeBytes, List<String> candidates) {
	}

	public record ReportFile(String name, String url, String lastModified, Long sizeBytes) {
	}

	public record SourceFile(String className, String lastModified) {
	}

	public record TestReports(String directory, List<ReportFile> files) {
	}

	public record ResolvedFile(Path path, String mediaType) {
	}

}
