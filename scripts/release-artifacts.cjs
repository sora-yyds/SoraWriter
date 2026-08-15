/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('node:fs');
const path = require('node:path');

function requiredPackageString(packageMetadata, key) {
  const value = packageMetadata[key];
  if (typeof value !== 'string' || value.trim() !== value || value.length === 0 || /[\\/\0]/u.test(value)) {
    throw new Error(`package.json ${key} must be a non-empty file-name-safe string.`);
  }
  return value;
}

function resolveReleaseArtifacts(repositoryRoot = path.resolve(__dirname, '..')) {
  const packagePath = path.join(repositoryRoot, 'package.json');
  const packageMetadata = JSON.parse(fs.readFileSync(packagePath, 'utf8'));
  const productName = requiredPackageString(packageMetadata, 'productName');
  const version = requiredPackageString(packageMetadata, 'version');

  return {
    repositoryRoot,
    productName,
    version,
    packagedExecutable: path.join(repositoryRoot, 'out', `${productName}-win32-x64`, `${productName}.exe`),
    // The installer file name deliberately avoids spaces: GitHub rewrites
    // special characters in release asset names, which would break the
    // installer lookup performed by the in-app updater.
    installer: path.join(
      repositoryRoot,
      'out',
      'make',
      'inno',
      'x64',
      `${productName}-${version}-Setup.exe`,
    ),
    portableArchive: path.join(
      repositoryRoot,
      'out',
      'make',
      'zip',
      'win32',
      'x64',
      `${productName}-win32-x64-${version}.zip`,
    ),
  };
}

module.exports = { resolveReleaseArtifacts };
