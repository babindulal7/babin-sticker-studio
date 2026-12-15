// Dedicated packaged-Mac acceptance only. Set all profile paths before any storage or window starts.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const DIRECTORIES = {
  appData: "config",
  userData: "userdata",
  sessionData: "userdata",
  temp: "temp",
  logs: "logs",
  crashDumps: "crashes",
};

function isolatePackagedMacAcceptance(app, env = process.env, platform = process.platform) {
  if (env.STICKER_PACKAGED_SMOKE_ROOT === undefined) return false;
  const runner =
    env.GITHUB_ACTIONS === "true" &&
    env.RUNNER_ENVIRONMENT === "self-hosted" &&
    env.RUNNER_NAME === "BABIN-MAC-FULL-CI" &&
    env.STICKER_MAC_SMOKE === "1";
  const local =
    env.STICKER_LOCAL_PACKAGED_SMOKE === "1" && !env.CI && !env.GITHUB_ACTIONS && !env.RUNNER_ENVIRONMENT;
  if (!app.isPackaged || platform !== "darwin" || (!runner && !local)) {
    throw new Error("Packaged smoke isolation requires the dedicated Mac runner or an explicit local test.");
  }
  const root = env.STICKER_PACKAGED_SMOKE_ROOT;
  const parent = fs.realpathSync(os.tmpdir());
  if (
    typeof root !== "string" ||
    !path.isAbsolute(root) ||
    path.dirname(root) !== parent ||
    !path.basename(root).startsWith("babin-packaged-mac-") ||
    fs.realpathSync(root) !== root
  ) {
    throw new Error("Invalid packaged acceptance root.");
  }
  const stat = fs.lstatSync(root);
  if (!stat.isDirectory() || stat.uid !== process.getuid() || (stat.mode & 0o077) !== 0) {
    throw new Error("Acceptance root must be private and owned by the runner.");
  }
  const paths = Object.entries(DIRECTORIES).map(([key, directory]) => {
    const target = path.join(root, directory);
    if (!fs.lstatSync(target).isDirectory() || fs.realpathSync(target) !== target) {
      throw new Error("Redirected acceptance directory.");
    }
    return [key, target];
  });
  for (const [key, target] of paths) app.setPath(key, target);
  return true;
}

module.exports = { isolatePackagedMacAcceptance };
