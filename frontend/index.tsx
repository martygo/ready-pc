// No interface yet. See backend/spec_test.lua for the test.
import { definePlugin, Field } from 'millennium';

export default definePlugin(() => ({
	title: 'GameFit spec test',
	icon: <span>GF</span>,
	content: <Field label="The test runs by itself. Read the result in the Millennium logs." />,
}));
