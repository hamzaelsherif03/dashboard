import { Router, type IRouter } from "express";
import healthRouter from "./health";
import teamRouter from "./team";
import scheduleRouter from "./schedule";
import holidaysRouter from "./holidays";
import swapsRouter from "./swaps";
import activityRouter from "./activity";

const router: IRouter = Router();

router.use(healthRouter);
router.use(teamRouter);
router.use(scheduleRouter);
router.use(holidaysRouter);
router.use(swapsRouter);
router.use(activityRouter);

export default router;
