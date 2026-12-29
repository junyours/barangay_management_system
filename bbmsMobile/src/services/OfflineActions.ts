// src/services/OfflineActions.ts
//
// One function per write action. Each one:
//   1. puts the real API call on the offline queue (uses the same endpoints
//      as src/api/residents.ts and src/api/households.ts), and
//   2. patches the local cache so the change shows up in the UI right away.
//
// Use shouldQueue(...) to decide: queue when there is no connection, OR when
// the call refers to something that only exists locally (a temp id).

import { LocalCache, newTempId, isTempId } from "./OfflineData";
import { isOnline } from "./network";

export type QueueFn = (item: {
  endpoint: string;
  method: "GET" | "POST" | "PUT" | "DELETE";
  data: any;
  tempId?: string;
}) => Promise<void>;

export const shouldQueue = (...ids: any[]) => !isOnline() || ids.some(isTempId);

// Same defaults residentApi.create() applies
const withResidentDefaults = (d: any) => ({
  ...d,
  citizenship: d.citizenship || "Filipino",
  place_of_birth: d.place_of_birth || "Opol, Misamis Oriental",
  civil_status: d.civil_status || "Single",
  voter_status: d.voter_status || "Not Registered",
  education_attainment: d.education_attainment || "N/A",
});

const fullName = (d: any) =>
  [d.first_name, d.middle_name, d.last_name, d.suffix]
    .filter(Boolean)
    .join(" ");

export const OfflineActions = {
  /** POST /census/households. Returns the temp household id. */
  createHousehold: async (
    queue: QueueFn,
    args: { householdData: any; zoneName?: string },
  ): Promise<string> => {
    const { householdData, zoneName } = args;
    const tempId = newTempId("household");
    await queue({
      endpoint: "/census/households",
      method: "POST",
      data: householdData,
      tempId,
    });
    await LocalCache.addHousehold({
      id: tempId,
      household_number: householdData.household_number,
      household_tracking_number: householdData.household_tracking_number,
      status: "pending",
      address: {
        zone: householdData.zone,
        street: householdData.street,
        subdivision: householdData.subdivision ?? null,
        barangay_zone: zoneName
          ? { id: householdData.zone, name: zoneName }
          : undefined,
      },
      residents: [],
    });
    return tempId;
  },

  /** PUT /census/households/:id */
  updateHousehold: async (
    queue: QueueFn,
    householdId: number | string,
    data: any,
  ) => {
    await queue({
      endpoint: `/census/households/${householdId}`,
      method: "PUT",
      data,
    });
    await LocalCache.updateHousehold(householdId, data);
  },

  /** POST /census/resident. Returns the local resident (id is a temp id). */
  createResident: async (queue: QueueFn, residentData: any) => {
    const tempId = newTempId("resident");
    const data = withResidentDefaults(residentData);
    await queue({ endpoint: "/census/resident", method: "POST", data, tempId });
    const local = {
      id: tempId,
      ...data,
      full_name: fullName(data),
      households: [],
    };
    await LocalCache.addResident(local);
    return local;
  },

  /** POST /census/households/add-resident (resident can be real or temp) */
  linkResident: async (
    queue: QueueFn,
    args: {
      householdId: number | string;
      resident: any;
      relationship: string;
      isPrimary: boolean;
    },
  ) => {
    const { householdId, resident, relationship, isPrimary } = args;
    await queue({
      endpoint: "/census/households/add-resident",
      method: "POST",
      data: {
        resident_id: resident.id,
        household_id: householdId,
        relationship_to_household: relationship,
        is_primary: isPrimary,
      },
    });
    await LocalCache.linkResidentToHousehold(
      householdId,
      resident,
      relationship,
      isPrimary,
    );
  },

  /** create resident + link, in order. Returns the local resident. */
  createResidentAndLink: async (
    queue: QueueFn,
    args: {
      residentData: any;
      householdId: number | string;
      relationship: string;
      isPrimary: boolean;
    },
  ) => {
    const local = await OfflineActions.createResident(queue, args.residentData);
    await OfflineActions.linkResident(queue, {
      householdId: args.householdId,
      resident: local,
      relationship: args.relationship,
      isPrimary: args.isPrimary,
    });
    return local;
  },

  /** POST /census/households/remove-resident */
  removeResident: async (
    queue: QueueFn,
    args: { householdId: number | string; residentId: number | string },
  ) => {
    await queue({
      endpoint: "/census/households/remove-resident",
      method: "POST",
      data: { resident_id: args.residentId, household_id: args.householdId },
    });
    await LocalCache.unlinkResident(args.householdId, args.residentId);
  },

  /** POST /geo/mark-house */
  geotag: async (
    queue: QueueFn,
    payload: {
      household_id: number | string;
      latitude: number;
      longitude: number;
      captured_at?: string;
    },
  ) => {
    await queue({ endpoint: "/geo/mark-house", method: "POST", data: payload });
    await LocalCache.setGeotag(payload.household_id, {
      household_id: payload.household_id,
      latitude: payload.latitude,
      longitude: payload.longitude,
      captured_at: payload.captured_at,
    });
  },

  /** POST /registrations/submit */
  submitForApproval: async (queue: QueueFn, payload: any) => {
    await queue({
      endpoint: "/registrations/submit",
      method: "POST",
      data: payload,
    });
  },
};
