const express = require('express');
const router = express.Router();
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const User = require('../models/User');

router.post('/stripe', express.raw({ type: 'application/json' }), async (req, res) => {
  const sig = req.headers['stripe-signature'];
  const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET;

  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, sig, endpointSecret);
  } catch (err) {
    console.error('Webhook signature verification failed:', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object;
      const userId = session.metadata.userId;
      
      await User.findByIdAndUpdate(userId, {
        tier: 'premium',
        subscriptionStatus: 'active',
        stripeSubscriptionId: session.subscription
      });
      break;
    }
    
    case 'invoice.payment_failed': {
      const subscription = event.data.object;
      const userId = subscription.metadata?.userId;
      
      if (userId) {
        await User.findByIdAndUpdate(userId, {
          subscriptionStatus: 'past_due'
        });
      }
      break;
    }
    
    case 'customer.subscription.deleted': {
      const subscription = event.data.object;
      const customer = await stripe.customers.retrieve(subscription.customer);
      const userId = customer.metadata.userId;
      
      if (userId) {
        await User.findByIdAndUpdate(userId, {
          tier: 'free',
          subscriptionStatus: 'canceled',
          stripeSubscriptionId: null
        });
      }
      break;
    }
  }

  res.json({ received: true });
});

module.exports = router;