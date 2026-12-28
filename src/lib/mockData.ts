import {
  DEMO_DATE,
  type Job,
  type JobType,
  type Truck,
} from "./dispatchTypes";

export const cityPresets = [
  { city: "Calgary SE", lat: 50.971, lng: -113.968 },
  { city: "Calgary SW", lat: 50.976, lng: -114.119 },
  { city: "Calgary NW", lat: 51.115, lng: -114.16 },
  { city: "Calgary NE", lat: 51.101, lng: -113.962 },
  { city: "Chestermere", lat: 51.045, lng: -113.823 },
  { city: "Okotoks", lat: 50.726, lng: -113.974 },
  { city: "Canmore", lat: 51.089, lng: -115.359 },
  { city: "Airdrie", lat: 51.291, lng: -114.015 },
  { city: "Cochrane", lat: 51.19, lng: -114.468 },
];

const installerNames = [
  "James Mitchell",
  "Ryan Anderson",
  "David Chen",
  "Michael Brooks",
  "Alex Thompson",
  "Daniel Wilson",
  "Chris Parker",
  "Kevin Reid",
  "Jason Miller",
  "Sam Morrison",
];

export const initialTrucks: Truck[] = installerNames.map((name, index) => ({
  id: `truck-${index + 1}`,
  name,
  truckNumber: index + 1,
  dailyCapacityHours: 8,
  maxLoadUnits: 40,
  status: "Available",
}));

const clientNames = [
  "Westbrook Residence",
  "Maple Ridge Kitchen",
  "The Henderson Family",
  "Aspen View Homes",
  "Copperfield Townhomes",
  "The Sullivan Family",
  "Mahogany Renovation",
  "Riverside Custom Homes",
  "The Bennett Family",
  "Hillcrest Kitchen",
  "The Peterson Family",
  "Bow Valley Residence",
  "Evergreen Interiors",
  "The Walker Family",
  "Stonegate Homes",
  "Bridgeland Loft",
  "The Campbell Family",
  "Mountain View Kitchen",
  "The Hughes Family",
  "Cranston Residence",
  "Lakeview Renovation",
  "The Robinson Family",
  "Sunset Ridge Homes",
  "The Turner Family",
  "Sage Hill Kitchen",
  "The Edwards Family",
  "Auburn Bay Residence",
  "The Foster Family",
];

const addresses = [
  "124 West Springs Way SW",
  "68 Maple Ridge Drive SE",
  "213 Chestermere Station",
  "47 Aspen Vista Way SW",
  "892 Copperfield Boulevard SE",
  "56 Sage Hill Road NW",
  "143 Mahogany Terrace SE",
  "220 River Avenue",
  "81 Nolanfield Crescent NW",
  "35 Hillcrest Avenue",
  "116 Cimarron Grove Close",
  "721 8 Street",
  "42 Evergreen Rise SW",
  "167 Reunion Grove NW",
  "92 Stonegate Drive",
  "408 1 Avenue NE",
  "64 Drake Landing Loop",
  "104 Three Sisters Drive",
  "31 Fireside Crescent",
  "213 Cranston Road SE",
  "5824 Lakeview Drive SW",
  "49 Bayside Lane",
  "188 Sunset Point",
  "72 Taradale Drive NE",
  "126 Sage Valley Road NW",
  "144 Riviera Way",
  "65 Auburn Bay Street SE",
  "310 Rainbow Falls Way",
];

const cityIndices = [
  1, 0, 4, 1, 0, 2, 0, 8, 2, 7, 5, 6, 1, 7,
  7, 3, 5, 6, 8, 0, 1, 7, 8, 3, 2, 8, 0, 4,
];

export const initialJobs: Job[] = clientNames.map((clientName, index) => {
  const preset = cityPresets[cityIndices[index] ?? 0] ?? cityPresets[0]!;

  let type: JobType = "Installation";
  if (index % 5 === 2) type = "Delivery";
  if (index % 7 === 4) type = "Service";

  const assigned = index < 18;
  const estimatedManHours =
    type === "Delivery"
      ? 1.5
      : type === "Service"
        ? 2
        : [3, 4, 2.5, 3.5][index % 4] ?? 3;

  const loadUnits =
    type === "Service" ? 2 : type === "Delivery" ? 12 : 8 + (index % 3) * 4;

  return {
    id: `JOB-${String(1041 + index)}`,
    clientName,
    address: addresses[index] ?? "Calgary residence",
    city: preset.city,
    lat: preset.lat + (index % 3 - 0.8) * 0.008,
    lng: preset.lng + (index % 4 - 1.5) * 0.009,
    type,
    estimatedManHours,
    loadUnits,
    scheduledDate: DEMO_DATE,
    assignedTruckId: assigned ? `truck-${(index % 10) + 1}` : null,
    sequenceOrder: assigned ? Math.floor(index / 10) + 1 : 0,
    status: assigned ? "Scheduled" : "Unassigned",
    notes:
      "Confirm access with homeowner 30 minutes before arrival. " +
      "Cabinet packages are labeled by room. Protect finished floors; " +
      "verify measurements before installation.",
  };
});
