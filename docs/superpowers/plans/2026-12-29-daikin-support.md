# Daikin Support Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a complete Homey driver for ProtoART Daikin S21 ClimateControl modules using the approved HTTP contract.

**Architecture:** Add a sixth `daikin` driver that reuses `ClimateControlDriver`, `ClimateControlDevice`, and `ApiClient`. Extend the existing shared temperature-input enum across every brand, then add the Daikin API types, driver composition, capabilities, flow cards, and tests without introducing a new framework.

**Tech Stack:** TypeScript, Homey Apps SDK v3, Homey Compose JSON, Node test runner, existing npm scripts.

**Spec:** `docs/superpowers/specs/2026-12-29-daikin-support-design.md`

## Global Constraints

- Use the existing HTTP `/control` endpoint, Basic Authentication, 15 second request timeout, polling, discovery rebinding, and polling failure gate.
- Do not edit generated `app.json`; restore it after validation if the validator regenerates it.
- Custom capability and flow-card IDs are app-global and must use the `daikin_` prefix.
- No new dependencies, generic driver framework, MQTT support, cloud support, version bump, merge, or store publish without explicit owner instruction.
- Each task requires a fresh-delegate review gate before the next task starts; the complete branch requires a final whole-branch review.
- The Daikin driver batch is non-deployable until Tasks 2 and 3 are complete; do not open separate intermediate PRs for its API and composition layers.

## Review Focus

- Shared temperature input: `external_api` must pass through the converter and be declared by every existing brand capability and flow card; Task 1 tests this.
- Daikin command contract: every setter must emit the vendor query parameter and canonical value, including `streamer`, `comfort`, and restart; Task 2 uses one aggregate URL assertion.
- Unknown or invalid telemetry: unknown enum values and non-number operating values must not break the poll; Task 3 source and behavior tests cover this.
- Flow-card wiring: every declared Daikin card must have its matching listener and every listener must have its card; Task 3 checks both directions.
- Pairing and release evidence: only the documented S21 family is claimed, and no real Daikin payload is invented; Task 3 pins model matching and leaves live hardware verification as a release gate.

---

### Task 1: Extend the shared temperature-input enum

**Files:**
- Modify: `lib/utils.ts`
- Modify: `.homeycompose/capabilities/lg_tinp.json`, `me_tinp.json`, `mhi_tinp.json`, `mhi_xy_tinp.json`, `pana_tinp.json`
- Modify: `drivers/lg/driver.flow.compose.json`, `drivers/mitsubishi_electric/driver.flow.compose.json`, `drivers/mitsubishi_heavy_industries/driver.flow.compose.json`, `drivers/mitsubishi_heavy_industries_xy/driver.flow.compose.json`, `drivers/panasonic/driver.flow.compose.json`
- Test: `test/logic.test.js`, `test/flow-card-listeners.test.js`

**Interfaces:**
- `TinpValue` becomes `internal | wireless | external | external_api`.
- `toTinpEnumValue` keeps its existing signature and null behavior for unknown values.

- [ ] **Step 1: Write failing tests.** If `node_modules` is absent, install the locked dependencies with `npm ci`. Add `external_api` to the pass-through cases and assert that every existing temperature-input capability and flow-card dropdown declares it. Run `npx tsc && node --test test/logic.test.js test/flow-card-listeners.test.js`. Expected: FAIL because the converter and existing definitions only accept three values.
- [ ] **Step 2: Implement the shared values.** Add `external_api` to `TINP_VALUES` and to each listed capability and flow-card values array. Do not change any other brand behavior.
- [ ] **Step 3: Verify.** Run the same targeted command and then `npx tsc --noEmit`. Expected: PASS.
- [ ] **Step 4: Review gate.** Send the full spec, diff, and clause results to a fresh delegate. Require sabotage probes that remove `external_api` from the converter and from one existing brand card and confirm the tests fail.

### Task 2: Add the Daikin HTTP API contract

**Files:**
- Modify: `lib/apiClient.ts`
- Create: `test/daikin-api.test.js`

**Interfaces:**
- Add `DaikinOperatingModeEnum`, `DaikinFanSpeedEnum`, `DaikinVaneModeEnum`, `DaikinWideVaneModeEnum`, `DaikinPresetEnum`, `DaikinHeatPump`, and `DaikinStatus`.
- Add `streamer?: string` to `ApiEndpoints`.
- Add `setStreamer(enabled: boolean): Promise<boolean>`.
- Widen `setPreset` to accept `PanasonicPresetEnum | DaikinPresetEnum`.

- [ ] **Step 1: Write a failing API test.** Mock `fetch` and exercise power, temperature, mode, fan, vane, widevane, Econo, Streamer, Preset, remote temperature, and restart with the Daikin endpoint map. Collect all request URLs and compare them in one aggregate assertion to the exact vendor query parameters and values. Expected: FAIL because `setStreamer` and the Daikin contract are absent.
- [ ] **Step 2: Implement the minimal API additions.** Add the types, endpoint key, setter, and preset union; reuse the existing generic request path and boolean conversion.
- [ ] **Step 3: Verify.** Run `npx tsc && node --test test/daikin-api.test.js`. Expected: PASS.
- [ ] **Step 4: Review gate.** Require a fresh delegate to check every HTTP reference row and to sabotage `setStreamer` and the preset union, confirming the test fails without each change.

### Task 3: Add the complete Daikin Homey driver

**Files:**
- Modify: `lib/utils.ts` to add an explicit `daikin` model claim with prefix `DAIKIN_S21_`.
- Create: `drivers/daikin/driver.ts`, `device.ts`, `driver.compose.json`, `driver.flow.compose.json`, `driver.settings.compose.json`.
- Create capabilities: `.homeycompose/capabilities/daikin_operating_mode.json`, `daikin_fan_speed.json`, `daikin_vane_mode.json`, `daikin_wide_vane_mode.json`, `daikin_eco.json`, `daikin_streamer.json`, `daikin_preset.json`, `daikin_tinp.json`, `daikin_compressor_frequency.json`.
- Test: `test/logic.test.js`, `test/device-guards.test.js`, `test/flow-card-listeners.test.js`
- Create: `test/daikin-driver.test.js` for the start-path telemetry test.

**Interfaces and builder choices within the approved contract:**
- Pairing claims `DAIKIN_S21_ATA_WIFI` and suffixed variants, with the existing optional `HW_` stripping; other Daikin families are not claimed.
- The driver uses brand `daikin`, the Task 2 API contract, and the existing settings and lifecycle methods. It calls the inherited `migrateCapabilities` hook with the new Daikin capability add-list and no removals.
- Canonical Homey operating-mode value is `fan`; raw `fan_only` is normalized to `fan` before base publication.
- Capability mapping: power uses `onoff`; target uses `target_temperature` with min 10, max 32, step 0.5; selected and unit room temperatures use `measure_temperature` and `measure_temperature.control`; return air uses `measure_temperature.return_air`; outdoor, pipe, and power use `measure_temperature.outside`, `measure_temperature.pipe_mid`, and `measure_power`; battery and humidity use the existing dynamically managed `measure_battery` and `measure_humidity` capabilities.
- Enum values are `auto,cool,fan,dry,heat,off` for mode; `auto,silent,slow,low,med,high,superhigh` for fan; `off,swing` for both vane capabilities; `normal,powerful,quiet,comfort` for preset; and all four temperature-input values.
- Econo and Streamer are boolean capabilities. Compressor frequency is a read-only `daikin_compressor_frequency` number capability in Hz.
- Flow cards follow the existing enum and boolean patterns. Enum groups cover `daikin_operating_mode`, `daikin_fan_speed`, `daikin_vane_mode`, `daikin_wide_vane_mode`, and `daikin_preset` with changed, is, and set cards. Temperature input `daikin_tinp` is read-only telemetry with changed and is cards only, no set card, and no capability listener. Boolean groups cover `daikin_eco` and `daikin_streamer` with true, false, is, and set cards. Remote temperature and restart actions use the existing base listener pattern. No new cards are added for standard telemetry sub-capabilities.
- Numeric Daikin operating values are published only when they are numbers; missing or non-number values publish null. Unknown enum values continue through `publishEnum`.
- Do not create `json/daikin.json` until a real payload is captured.

- [ ] **Step 1: Write failing tests.** Add Daikin model-match and non-S21 rejection cases, source pins for every endpoint and status publication, lifecycle checks for the new brand, flow-card listener/compose pairing checks, and a start-path test with a minimal Homey device stub that records the real `updateStatus` capability writes for a complete documented payload and invalid numeric and enum values. Run `npx tsc && node --test test/logic.test.js test/device-guards.test.js test/flow-card-listeners.test.js test/daikin-driver.test.js`. Expected: FAIL because the Daikin files and explicit model claim do not exist.
- [ ] **Step 2: Implement the driver batch.** Add the model claim, driver and device classes, composition files, settings, and capability definitions. Reuse existing icons and assets; add no new dependency or generic abstraction.
- [ ] **Step 3: Verify the target tests.** Run the targeted command above. Expected: PASS.
- [ ] **Step 4: Run the full battery.** From the repo root run `npx tsc --noEmit`, `npx homey app validate --level publish`, and `npm test`. Restore generated `app.json` changes and confirm the working diff contains only intended files. Expected: all PASS.
- [ ] **Step 5: Final review.** Send the full approved spec, ledger of accepted risks, and complete branch diff to a fresh delegate for a whole-branch review. Require clause-by-clause results and sabotage checks for each new independent test assertion. After approval and green CI, hand the owner the exact merge command; the owner merges.

## Execution Handoff

Owner selected subagent-driven execution on 2026-12-29, with parallel work where task boundaries allow and four inference slots available. Tasks 1 and 2 may run in parallel in isolated clones; Task 3 waits for both task reviews.
