# Publishing 0.3.0

The package is `semantic-values@0.3.0`. It is ESM only, needs Node 22 or newer, and lists Zod `^4.6.7` as a required peer dependency, which means the application must install Zod itself. It is MIT licensed. `publishConfig` in `package.json` makes it public on the npm registry.

## Check the package

```sh
npm ci --ignore-scripts
npm run check
npm pack --dry-run
```

The checks install the packed package and test its exports, its type declarations, its runtime guarantees, and rebuilding values in a separate program. `prepack` rebuilds the JavaScript and the declarations, and `prepublishOnly` runs all the checks before a normal publish. Don't skip these scripts for a release.

The package file contains `package.json`, the README, the MIT license, the API reference, the lint rules page, the lint rules in `lint/`, and the built JavaScript and declarations. The package check rejects any file it doesn't expect, without depending on the names of internal modules. Source code, tests, local configuration, logs and review files are left out.

## Publish a release

1. Log in to npm with its normal login flow and two-factor authentication. Keep your credentials outside this repository.
2. Run `npm whoami --registry=https://registry.npmjs.org/` to confirm which account you are using, and check that it can publish `semantic-values`. A 404 when you look up a package name doesn't reserve the name or prove you can publish it.
3. Run the checks above from the clean commit you are releasing. Look at the actual file `npm pack` produces, not only its file list.
4. Once the release is approved, run `npm publish`. The registry and public access are already set, so no other changes to the package metadata are needed.
5. Run `npm view semantic-values@0.3.0 version dist.integrity --registry=https://registry.npmjs.org/` to confirm the release. Check that it is public, and install it in a new project to test it.

The repository has no publishing credentials and no automatic publishing workflow. `npm pack` and `--dry-run` don't publish anything. Making the GitHub repository public is a separate step from publishing to npm.
