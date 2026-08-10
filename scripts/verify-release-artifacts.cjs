/* eslint-disable @typescript-eslint/no-require-imports */
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { resolveReleaseArtifacts } = require('./release-artifacts.cjs');

function inspectArtifact(repositoryRoot, artifactPath) {
  const stats = fs.statSync(artifactPath, { throwIfNoEntry: false });
  if (!stats?.isFile() || stats.size <= 0) {
    throw new Error(`Release artifact is missing or empty: ${artifactPath}`);
  }
  const sha256 = createHash('sha256').update(fs.readFileSync(artifactPath)).digest('hex').toUpperCase();
  return {
    path: path.relative(repositoryRoot, artifactPath).replaceAll(path.sep, '/'),
    size: stats.size,
    sha256,
  };
}

function main() {
  const artifacts = resolveReleaseArtifacts();
  console.log(JSON.stringify({
    productName: artifacts.productName,
    version: artifacts.version,
    packagedExecutable: inspectArtifact(artifacts.repositoryRoot, artifacts.packagedExecutable),
    installer: inspectArtifact(artifacts.repositoryRoot, artifacts.installer),
    portableArchive: inspectArtifact(artifacts.repositoryRoot, artifacts.portableArchive),
  }, null, 2));
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.stack ?? error.message : String(error));
  process.exitCode = 1;
}
