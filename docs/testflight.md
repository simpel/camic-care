# TestFlight

Actions → *TestFlight* → Run workflow. It builds the app, signs it, uploads it, and is done when Apple has looked it through. Every run gets its own build number, and the version is the one in `package.json`. GitHub shows the button once the workflow is on `main`.

The app talks to `https://api.camic.app`, so the server has to be running there before a build is of any use ([deployment](deployment.md)).

## Set up, once

1. [App Store Connect](https://appstoreconnect.apple.com/apps): make the app with the bundle ID `app.camic.care`. It has to be registered first under [Identifiers](https://developer.apple.com/account/resources/identifiers/list), and can't be changed once a build is uploaded.
2. GitHub → Settings → Environments → new environment `app-store`:

| Name | Kind | What |
| --- | --- | --- |
| `APPLE_TEAM_ID` | variable | The ten characters under Membership in the Apple Developer account |
| `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY` | secrets | App Store Connect → Users and Access → Integrations → a **team** key with the role *Admin*, which makes the certificate and profile. `ASC_KEY` is the text of the `.p8` file, which downloads once |

3. TestFlight → Internal Testing → a group with *automatic distribution*. Its members, up to 100 with a role in App Store Connect, get every build at once, without a review. Others need External Testing and Apple's beta review.

A build lasts 90 days.
