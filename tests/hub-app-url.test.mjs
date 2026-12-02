import assert from "node:assert/strict";
import test from "node:test";
import { getHubAppUrl } from "../lib/hub-app-url.ts";

const envKeys = [
  "HUB_APP_URL",
  "VERCEL_PROJECT_PRODUCTION_URL",
  "VERCEL_URL",
];

function withEnvironment(values, callback) {
  const previous = Object.fromEntries(
    envKeys.map((key) => [key, process.env[key]]),
  );
  for (const key of envKeys) {
    if (values[key] === undefined) delete process.env[key];
    else process.env[key] = values[key];
  }
  try {
    callback();
  } finally {
    for (const key of envKeys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
}

test("uses the configured app URL when present", () => {
  withEnvironment(
    {
      HUB_APP_URL: "https://hub.example.edu",
      VERCEL_PROJECT_PRODUCTION_URL: "ntu-hub.vercel.app",
    },
    () => {
      assert.equal(getHubAppUrl()?.origin, "https://hub.example.edu");
    },
  );
});

test("falls back to the stable Vercel production domain", () => {
  withEnvironment(
    { VERCEL_PROJECT_PRODUCTION_URL: "ntu-hub.vercel.app" },
    () => {
      assert.equal(getHubAppUrl()?.origin, "https://ntu-hub.vercel.app");
    },
  );
});

test("uses the Vercel deployment URL when no production alias exists", () => {
  withEnvironment({ VERCEL_URL: "ntu-hub-preview.vercel.app" }, () => {
    assert.equal(getHubAppUrl()?.origin, "https://ntu-hub-preview.vercel.app");
  });
});

test("replaces a localhost URL with the Vercel URL in production", () => {
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  try {
    withEnvironment(
      {
        HUB_APP_URL: "http://localhost:3000",
        VERCEL_PROJECT_PRODUCTION_URL: "ntu-hub.vercel.app",
      },
      () => {
        assert.equal(getHubAppUrl()?.origin, "https://ntu-hub.vercel.app");
      },
    );
  } finally {
    if (previous === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous;
  }
});

test("rejects unsafe or missing URLs instead of using localhost in production", () => {
  withEnvironment(
    {
      HUB_APP_URL: "javascript:alert(1)",
      VERCEL_PROJECT_PRODUCTION_URL: "ntu-hub.vercel.app",
    },
    () => assert.equal(getHubAppUrl(), null),
  );
  withEnvironment({}, () => assert.equal(getHubAppUrl(), null));
});
