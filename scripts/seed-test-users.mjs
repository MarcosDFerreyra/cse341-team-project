// OPTIONAL test helper. Do NOT commit this file to the team repository.
//
// Creates (or removes) test users so you can try paging, search, and the role filter.
// Put it in a "scripts" folder in your project, then run, from the project folder:
//
//   node --env-file=.env scripts/seed-test-users.mjs create     (adds 25 test users; the first 3 are admins)
//   node --env-file=.env scripts/seed-test-users.mjs remove     (deletes only the test users)
//
// It writes to whichever database your .env points to. If that is the shared team database,
// teammates will see these users too, so tell them and run "remove" when you are done.
// Test users all have a username that starts with "zz_test_" and the password "TestPassw0rd!".
import { connectToDb, closeDb } from '../src/db/connect.js';
import { createUser } from '../src/models/users.js';
import { User } from '../src/models/schemas/users.js';
import { Role } from '../src/models/schemas/roles.js';

const PREFIX = 'zz_test_';
const COUNT = 25;
const ADMIN_COUNT = 3;
const PASSWORD = 'TestPassw0rd!';

const createTestUsers = async () => {
    for (let number = 1; number <= COUNT; number += 1) {
        const suffix = String(number).padStart(2, '0');

        try {
            await createUser(`Test User ${suffix}`, `${PREFIX}${suffix}`, `${PREFIX}${suffix}@example.com`, PASSWORD);
        } catch (error) {
            if (error.code !== 11000) {
                throw error;
            }

            console.log(`Skipped ${PREFIX}${suffix} (already exists)`);
        }
    }

    const adminRole = await Role.findOne({ name: 'admin' });

    if (!adminRole) {
        console.log('No admin role found, so no test admins were created. Run the roles seed first.');
        return;
    }

    const adminUsernames = Array.from({ length: ADMIN_COUNT }, (_, index) => `${PREFIX}${String(index + 1).padStart(2, '0')}`);

    await User.updateMany({ username: { $in: adminUsernames } }, { role: adminRole._id });
    console.log(`Created ${COUNT} test users; ${adminUsernames.join(', ')} are admins.`);
};

const removeTestUsers = async () => {
    const result = await User.deleteMany({ username: new RegExp(`^${PREFIX}`) });

    console.log(`Removed ${result.deletedCount} test users.`);
};

const command = process.argv[2];

if (command !== 'create' && command !== 'remove') {
    console.log('Usage: node --env-file=.env scripts/seed-test-users.mjs create|remove');
    process.exit(1);
}

try {
    await connectToDb();
    console.log(`Connected to database "${process.env.MONGODB_DB_NAME}".`);
    await (command === 'create' ? createTestUsers() : removeTestUsers());
} finally {
    await closeDb();
}
