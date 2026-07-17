import { Router, type IRouter } from "express";
import healthRouter from "./health";
import leadsRouter from "./leads";
import callsRouter from "./calls";
import dashboardRouter from "./dashboard";
import settingsRouter from "./settings";
import webhooksRouter from "./webhooks";
import voiceRouter from "./voice/index";
import eventsRouter from "./events";

const router: IRouter = Router();

router.use(healthRouter);
router.use(eventsRouter);
router.use(leadsRouter);
router.use(callsRouter);
router.use(dashboardRouter);
router.use(settingsRouter);
router.use(webhooksRouter);
router.use(voiceRouter);

export default router;
