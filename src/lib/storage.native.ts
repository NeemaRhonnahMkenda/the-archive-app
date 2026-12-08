// src/lib/storage.native.ts
// Phones (Android and iPhone): keep the login in expo-sqlite's localStorage.
// Metro picks this file instead of storage.ts when building for a phone.

import "expo-sqlite/localStorage/install";

export const authStorage = localStorage;
