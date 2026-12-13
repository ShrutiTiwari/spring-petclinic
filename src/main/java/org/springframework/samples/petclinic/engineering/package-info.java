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

/**
 * Development-only support for the Engineering Health Dashboard.
 * <p>
 * Every bean in this package is active only under the {@code dev} Spring profile. The
 * package serves an allow-listed set of existing build reports and source files to
 * loopback clients. It never generates reports, never parses them and never makes
 * engineering judgements: extraction, assessment and presentation happen in the
 * dashboard's JavaScript under {@code src/dev/engineering-dashboard}.
 */
package org.springframework.samples.petclinic.engineering;
