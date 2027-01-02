#!/usr/bin/env node

import { run } from "../src/cli.js";

run().catch((error) => {
  console.error(`devfactory: ${error.message}`);
  process.exitCode = 1;
});
