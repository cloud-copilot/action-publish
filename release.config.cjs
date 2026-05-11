const path = require('node:path');

/**
 * Reads and validates the requested release versioning strategy.
 *
 * @returns {'patch-only' | 'semver'} The requested release strategy.
 */
function releaseStrategy() {
  const strategy = process.env.CLOUD_COPILOT_RELEASE_STRATEGY || 'patch-only';
  if (strategy !== 'patch-only' && strategy !== 'semver') {
    throw new Error(`Invalid release-strategy: ${strategy}. Expected "patch-only" or "semver".`);
  }
  return strategy;
}

/**
 * Builds the commit-analyzer configuration for the requested release strategy.
 *
 * @returns {Array<string | object>} The semantic-release commit-analyzer plugin configuration.
 */
function commitAnalyzerPlugin() {
  if (releaseStrategy() === 'semver') {
    return ['@semantic-release/commit-analyzer'];
  }

  return [
    '@semantic-release/commit-analyzer',
    {
      releaseRules: [
        { type: 'feat', release: 'patch' },
        { type: 'fix', release: 'patch' },
        { breaking: true, release: 'patch' },
        { type: '*', release: 'patch' },
      ],
    },
  ];
}

/**
 * Returns true when the action caller requested generated version-file support.
 *
 * @returns {boolean} True when a version file should be generated during semantic-release prepare.
 */
function shouldWriteVersionFile() {
  return Boolean(process.env.CLOUD_COPILOT_UPDATE_VERSION_FILE);
}

/**
 * Builds the semantic-release git asset list for the current action inputs.
 *
 * @returns {string[]} Files semantic-release should commit after preparing a release.
 */
function gitAssets() {
  const assets = ['package.json', 'package-lock.json', 'CHANGELOG.md'];
  if (shouldWriteVersionFile()) {
    assets.push(process.env.CLOUD_COPILOT_UPDATE_VERSION_FILE);
  }
  return assets;
}

/**
 * Builds the optional semantic-release exec plugin entry used to update a package version file.
 *
 * @returns {Array<string | object> | undefined} The exec plugin config, or undefined when not requested.
 */
function versionFilePlugin() {
  if (!shouldWriteVersionFile()) {
    return undefined;
  }

  if (!process.env.CLOUD_COPILOT_VERSION_EXPORT_NAME) {
    throw new Error('version-export-name is required when update-version-file is set');
  }

  const writerPath = path.join(__dirname, 'write-version-file.cjs');
  return [
    '@semantic-release/exec',
    {
      prepareCmd: `node ${JSON.stringify(writerPath)} "\${nextRelease.version}"`,
    },
  ];
}

const plugins = [
  commitAnalyzerPlugin(),
  '@semantic-release/release-notes-generator',
  '@semantic-release/changelog',
  ['@semantic-release/npm', { npmPublish: true }],
];

const versionPlugin = versionFilePlugin();
if (versionPlugin) {
  plugins.push(versionPlugin);
}

plugins.push(
  [
    '@semantic-release/git',
    {
      assets: gitAssets(),
      message: 'chore(release): ${nextRelease.version} [skip ci]',
    },
  ],
  ['@semantic-release/github', { assets: [] }]
);

module.exports = {
  branches: ['main'],
  plugins,
};
