/**
 * POST /orders → create an order with a locked price and a short code.
 * The customer then sends the code + payment screenshot on WhatsApp.
 */
import { Router } from 'express';
import { createOrder } from '../../lib/orders';
import { rateLimit } from '../../middleware/rateLimit';

export const ordersRouter = Router();

ordersRouter.post('/', rateLimit({ max: 10, windowMs: 10 * 60_000 }), async (req, res) => {
  const order = await createOrder(req.body);
  res.status(201).set('Cache-Control', 'no-store').json(order);
});
