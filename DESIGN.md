# ESSAFARIA travel editorial design

The public website serves travel agencies that prepare visa dossiers, submit supporting documents and follow applications. The original ESSAFARIA logo, Barlow and Plex Arabic connect the public pages with the agency and staff workspaces.

## Public cover

Three documentary films share one accessible cover. The hand-drawn ESSAFARIA title sits on the horizon, with a lower placement on phones. Its nine shapes are decorative. The heading includes the brand as real text and a localized description of the service. Barlow is used for Latin headlines and body text, Barlow Condensed for short chapter captions and IBM Plex Sans Arabic for Arabic. The configured logo takes precedence in navigation. Sign-in, registration and the private workspaces keep their own presentation.

Visitors can continue from the cover to an aircraft window, three illustrated agency guides and a partnership invitation. The Academy exercise is linked directly from the journal. The three-step example opens in a native dialog on demand. Its stable fragment is `#visa-services`. The reader can select a scene or search for an example country before moving on to document review. The localized sample form opens separately. The demonstration reads no traveller or agency data. The guides link to the demonstration, the document request answer and the partnership process.

## Photography

Cappadocia, Paris and Dubai are destinations in the films. They do not imply availability of visa products. Original film credits and location names are stored in `src/lib/public-films.ts`. The travel photography and licences are recorded in `public/images/travel/credits.json`. Social previews use the actual dimensions and localized captions of the Cappadocia, Washington Dulles and Algiers images.

## Motion and responsive layout

The first still and its text are available in the HTML response. A single silent film plays in view, with a pause control and direct scene selection. Slow networks, data saving and reduced motion start with a still. The navigation uses native links. Editorial photographs reveal once and the title settles as the reader scrolls. Keep lists and form controls still while the reader uses them.

## Agency and staff

Agency work starts with two tasks, creating a visa file by destination and finding a file by its reference or traveller. Both submit to the existing scoped application routes. Linked counts lead into matching queues. Document requests, recent files and the DZD balance are visible at a glance. The ledger appears only for authorized roles. The staff dashboard organizes its queue by priority and age. Mobile records show the traveller, destination, status and next action without requiring a seven-column table.

## Identity and shared components

The configured ESSAFARIA logo takes precedence over the bundled travel mark. The public pages pair white with the navy of the travel mark. A narrow gold rule marks the current page and the progress of the selected film. Reserve filled buttons for primary actions. Keep the existing operational palette and semantic status colors inside the workspaces.

The public header groups information links separately from agency registration, sign-in and language selection. The agency shell uses horizontal navigation on desktop and a drawer and bottom navigation on phones. Staff use the grouped Back Office rail. Dossier details keep their overview, documents, messages and activity tabs. Shared application buttons, inputs, filter bars, data tables, status badges and empty states keep their established routes and component APIs.

Controls have at least 44 pixels of touch height on the redesigned primary paths. Private surfaces use compact 4–6 pixel radii, 12–24 pixel spacing, visible focus and tabular amounts. Registration groups company, contact and consent fields and associates server errors with their fields. The service register, menu and forms support keyboard operation. Photography and motion belong to public pages.
