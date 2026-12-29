# Daikin Support Design

## Intent

Add a Homey driver for ProtoART ClimateControl modules using the Daikin S21 interface. The module is identified by the vendor family name `DAIKIN_S21_ATA_WIFI`; the HTTP API is documented at https://protoart.net/knowledgebase/daikin_s21_ata_wifi_http_api_mqtt_topics/.

## Goals

- Pair Daikin modules through the existing mDNS discovery flow.
- Expose the documented Daikin controls and telemetry through the existing `ApiClient`, base driver, and base device architecture.
- Provide the same kinds of Homey capabilities and flow cards as the existing brand drivers.

## Approaches

1. Add a sixth `daikin` driver and reuse the existing base classes. This is recommended because it is the smallest change consistent with the current codebase.
2. Add only basic controls. This is smaller but leaves most of the supplied HTTP reference unused.
3. Introduce a generic brand configuration system. This is not justified for one new brand and would require a broader refactor.

The owner selected approach 1 through the full documented driver decision. Approach 3 remains rejected.

## Constraints

- Use the existing HTTP `/control` endpoint, Basic Authentication support, request timeouts, polling, discovery rebinding, and error handling.
- Do not change generated `app.json` directly.
- Custom capability and flow-card IDs must be app-global and brand-prefixed.
- Every new or changed test must be run, and the project battery must pass before completion.
- No merge, version bump, or store publish without the owner's explicit instruction.

## Numbered contract

1. **Pairing:** Create `drivers/daikin` with brand ID `daikin`. It claims the documented `DAIKIN_S21_ATA_WIFI` model, including the existing optional `HW_` prefix handling, and does not claim another brand's models.
2. **HTTP controls:** Map power, set temperature, operating mode, fan speed, vertical vane, horizontal widevane, Econo, Streamer, Preset, and remote temperature to the exact query parameter names in the vendor reference. Restart continues to use `cmd=restart`.
3. **Capabilities:** Add brand-prefixed capabilities for operating mode, fan speed, vane mode, wide vane mode, Econo, Streamer, Preset, temperature input, and compressor frequency. Reuse standard capabilities for power, target temperature, temperatures, power consumption, battery, and humidity.
4. **Telemetry:** Read `/control` and publish the documented Daikin values: room temperature, return air, outdoor air, pipe temperature, compressor frequency, power consumption, and temperature input. Use guarded enum publication so an unknown firmware value does not make the device unavailable.
5. **Temperature input:** Support all four vendor values: `internal`, `wireless`, `external`, and `external_api`. The implementation extends the shared temperature-input enum and every existing brand's capability and flow-card value lists, because the shared publisher otherwise receives an undeclared value.
6. **Flow cards:** Mirror the existing brand-driver conventions for enum and boolean capabilities. Enum cards have changed, is, and set listeners; boolean cards have true, false, is, and set listeners. Read-only telemetry does not gain new action cards.
7. **Settings and lifecycle:** Reuse the existing polling interval, temperature step, password setting, migration hook, polling failure gate, and discovery rebind behavior.
8. **Tests:** Add coverage for Daikin model matching, endpoint mapping, status publication, all four temperature-input values, and flow-card wiring. Run TypeScript checking, Homey publish validation, and the complete test suite.

## Non-goals

- MQTT support, cloud integration, and module metadata such as Wi-Fi, firmware, serial number, and uptime.
- Defrost, filter, fault-code, or other features not present in the supplied Daikin reference.
- A new generic driver framework or changes to unrelated brand behavior beyond the shared temperature-input enum required by clause 5.

## Owner decisions

- Owner selected the full documented Daikin driver for clauses 3 and 4.
- Owner selected the shared temperature-input enum and every existing brand definition for clause 5.

## Builder calls for owner review

- Use approach 1: add `drivers/daikin` as the sixth driver and reuse the existing base classes and `ApiClient`, without a generic brand configuration system.
- Follow the existing brand-driver patterns for capabilities, flow-card listeners, settings, lifecycle handling, and tests.
- Do not invent a status payload or discovery result; require real Daikin hardware verification before release.

## Approval status

Approved by the owner in chat on 2026-12-29. The owner also selected the full documented driver and the shared temperature-input enum update before this approval.

## Verification notes

The vendor reference was retrieved successfully. The supported-models page was also retrieved. A local request to `heatpump.local/control` could not be made because DNS resolution timed out in the container, so a real Daikin status payload and live discovery result remain required before release.
