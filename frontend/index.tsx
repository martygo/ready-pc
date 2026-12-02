// No settings page. The score box is in webkit/index.ts.
import { definePlugin, Field } from 'millennium';

export default definePlugin(() => ({
	title: 'ReadyPC',
	icon: <span>RP</span>,
	content: <Field label={"Open a game's store page to see its score."} />,
}));
