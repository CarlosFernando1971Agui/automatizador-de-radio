const fs = require("fs");
const path = require("path");

function toPosix(p) {
  return String(p || "").replace(/\\/g, "/");
}

function toRelativeRadioPath(radioRoot, filePath) {
  if (!radioRoot || !filePath) return null;
  try {
    const rootResolved = path.resolve(radioRoot);
    const fileResolved = path.resolve(filePath);
    const rel = path.relative(rootResolved, fileResolved);
    if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) return null;
    return toPosix(rel);
  } catch {
    return null;
  }
}

function resolveRadioPath(radioRoot, relPath, absPath) {
  const candidates = [];
  if (radioRoot && relPath) {
    const safeRel = toPosix(relPath).replace(/^\/+/, "");
    candidates.push(path.join(path.resolve(radioRoot), ...safeRel.split("/")));
  }
  if (absPath) {
    candidates.push(path.resolve(absPath));
  }

  for (const candidate of candidates) {
    try {
      if (candidate && fs.existsSync(candidate)) {
        return {
          ok: true,
          path: candidate,
          url: "file:///" + toPosix(candidate)
        };
      }
    } catch {
      // Continua con el siguiente candidato
    }
  }

  return {
    ok: false,
    path: absPath || null,
    url: null
  };
}

module.exports = {
  toRelativeRadioPath,
  resolveRadioPath
};
