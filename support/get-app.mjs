// Downloads the KidSafe repository into ./app the first time, so the emulator can load its firestore.rules
// and the tests can open the parent app (app/dashboard).
// To test a local copy instead, set APP_REPO to its folder, e.g. APP_REPO=../kidsafe-parental-control
import { execSync } from "node:child_process";
import fs from "node:fs";

if (!fs.existsSync("app/dashboard/index.html")) {
  const repo = process.env.APP_REPO || "https://github.com/Indeewari04/kidsafe-parental-control.git";
  console.log(`Getting KidSafe from ${repo} ...`);
  execSync(`git clone --depth 1 "${repo}" app`, { stdio: "inherit" });
}
