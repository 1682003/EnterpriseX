import { Router } from "express";
import { z } from "zod";
import { aiOrchestrator } from "../services/ai/orchestrator";

export const aiRouter = Router();

const assistSchema = z.object({
  question: z.string().trim().min(3).max(2000)
});

aiRouter.post("/assist", async (req, res, next) => {
  try {
    const input = assistSchema.parse(req.body);

    const result = await aiOrchestrator.assist(input.question);

    res.status(200).json({
      success: true,
      data: result,
      requestId: req.requestId
    });
  } catch (error) {
    next(error);
  }
});
