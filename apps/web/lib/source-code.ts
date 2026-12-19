// AGPL-3.0 section 13: everyone who uses this service over the network is
// offered the source of the version it runs. This fork's source is public at
// this address; a deployment built from another fork sets
// NEXT_PUBLIC_SOURCE_CODE_URL at build time to point at its own.
export const SOURCE_CODE_URL =
  process.env.NEXT_PUBLIC_SOURCE_CODE_URL || "https://github.com/Bhanuteja917/nodedr-restaurant-pos";

// The original project this service is built on.
export const UPSTREAM_NAME = "Nodedr OrderRestro";
// Its copyright holder (see NOTICE and COPYRIGHT).
export const UPSTREAM_AUTHOR = "Raktim Ranjit";
