import "@testing-library/jest-dom";

// next/jest loads .env, so a real key would let a test reach the paid avatar service. Tests that need one set a fake.
process.env.ANAM_API_KEY = "";
