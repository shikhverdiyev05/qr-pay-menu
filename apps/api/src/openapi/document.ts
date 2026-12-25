import {
  bonusAdjustSchema,
  cashMovementSchema,
  categorySchema,
  closeShiftSchema,
  createOrderSchema,
  createUserSchema,
  createVenueSchema,
  customerLookupSchema,
  customerQuerySchema,
  customerSchema,
  dailyReportPreviewSchema,
  dailyReportSettingsSchema,
  expenseQuerySchema,
  expenseSchema,
  forgotPasswordSchema,
  ingredientSchema,
  loginSchema,
  loyaltySettingsSchema,
  menuItemSchema,
  reservationQuerySchema,
  reservationSchema,
  reservationStatusSchema,
  openShiftSchema,
  orderDiscountSchema,
  pageQuerySchema,
  payRateSchema,
  paymentQuerySchema,
  payoutQuerySchema,
  payoutSchema,
  purchaseOrderSchema,
  purchaseQuerySchema,
  receivePurchaseSchema,
  supplierEntrySchema,
  supplierSchema,
  posOrderSchema,
  recipeSchema,
  refundSchema,
  reorderSchema,
  reportQuerySchema,
  resetPasswordSchema,
  setOrderCustomerSchema,
  settlePaymentSchema,
  startPaymentSchema,
  startTableSessionSchema,
  stockChangeSchema,
  stockMovementQuerySchema,
  testCheckoutSchema,
  tableSchema,
  twoFactorEnableSchema,
  twoFactorLoginSchema,
  updateOrderStatusSchema,
  venueSettingsSchema,
  venueStatusSchema,
  workEntryQuerySchema,
  workEntrySchema,
  workTimesSchema,
  type Permission,
} from '@qrpay/shared';
import { z } from 'zod';
import { env } from '../config/env';

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';
/** public: anyone. table: the qp_table cookie of a scanned QR code. staff: a signed-in user. */
type Access = 'public' | 'table' | 'staff';

export interface Operation {
  method: Method;
  /** Express style, with :params. */
  path: string;
  tag: string;
  summary: string;
  access: Access;
  permission?: Permission;
  body?: z.ZodType | 'image';
  query?: z.ZodType;
  status?: 200 | 201 | 202;
  csv?: boolean;
}

const op = (
  method: Method,
  path: string,
  tag: string,
  access: Access,
  summary: string,
  extra: Partial<Operation> = {},
): Operation => ({ method, path, tag, access, summary, ...extra });

const AUTH = '/api/v1/auth';
const PUB = '/api/v1/public';
const ADMIN = '/api/v1/admin';

export const OPERATIONS: Operation[] = [
  op('get', '/healthz', 'System', 'public', 'The process is running'),
  op('get', '/readyz', 'System', 'public', 'MongoDB and Redis answer'),

  op('post', `${AUTH}/login`, 'Auth', 'public', 'Sign in. With 2FA on, returns a challenge', {
    body: loginSchema,
  }),
  op('post', `${AUTH}/login/2fa`, 'Auth', 'public', 'Finish sign-in with a TOTP code', {
    body: twoFactorLoginSchema,
  }),
  op('post', `${AUTH}/refresh`, 'Auth', 'public', 'New access token from the qp_refresh cookie'),
  op('post', `${AUTH}/logout`, 'Auth', 'staff', 'End this session'),
  op('get', `${AUTH}/me`, 'Auth', 'staff', 'The signed-in user'),
  op('post', `${AUTH}/password/forgot`, 'Auth', 'public', 'E-mail a reset link', {
    body: forgotPasswordSchema,
    status: 202,
  }),
  op('post', `${AUTH}/password/reset`, 'Auth', 'public', 'Set a new password with the link', {
    body: resetPasswordSchema,
  }),
  op('post', `${AUTH}/2fa/setup`, 'Auth', 'staff', 'Create a TOTP secret'),
  op('post', `${AUTH}/2fa/enable`, 'Auth', 'staff', 'Turn 2FA on with a first code', {
    body: twoFactorEnableSchema,
  }),

  op('post', `${PUB}/sessions`, 'Customer', 'public', 'Open a table session from a QR token', {
    body: startTableSessionSchema,
  }),
  op('get', `${PUB}/session`, 'Customer', 'table', 'The current table and venue'),
  op('get', `${PUB}/venues/:slug`, 'Customer', 'public', 'Contact details and hours of a venue'),
  op('post', `${PUB}/venues/:slug/reservations`, 'Customer', 'public', 'Book a table', {
    body: reservationSchema,
    status: 201,
  }),
  op('get', `${PUB}/venues/:slug/menu`, 'Customer', 'public', 'Active menu of a venue'),
  op('get', `${PUB}/images/:name`, 'Customer', 'public', 'A menu picture or logo (WebP)'),
  op('post', `${PUB}/orders`, 'Customer', 'table', 'Place an order. Prices come from the server', {
    body: createOrderSchema,
    status: 201,
  }),
  op('get', `${PUB}/orders`, 'Customer', 'table', 'Orders of this phone'),
  op('get', `${PUB}/orders/:id`, 'Customer', 'table', 'One order of this phone'),
  op('post', `${PUB}/orders/:id/pay`, 'Customer', 'table', 'Start paying an online order', {
    body: startPaymentSchema,
  }),
  op('get', `${PUB}/payments/:id`, 'Customer', 'table', 'Status of one payment of this phone'),
  op('post', '/api/v1/webhooks/:provider', 'Webhooks', 'public', 'Signed provider callback'),
  ...(env.PAYMENT_PROVIDER === 'mock'
    ? [
        op('get', `${PUB}/test-checkout/:ref`, 'Development', 'public', 'Fake bank page'),
        op('post', `${PUB}/test-checkout/:ref`, 'Development', 'public', 'Fake bank answer', {
          body: testCheckoutSchema,
        }),
      ]
    : []),

  op('get', '/api/v1/platform/venues', 'Platform', 'staff', 'All venues', {
    permission: 'venue:create',
  }),
  op('post', '/api/v1/platform/venues', 'Platform', 'staff', 'Create a venue with its owner', {
    permission: 'venue:create',
    body: createVenueSchema,
    status: 201,
  }),
  op('patch', '/api/v1/platform/venues/:id', 'Platform', 'staff', 'Suspend or reactivate', {
    permission: 'venue:create',
    body: venueStatusSchema,
  }),
  op('get', '/api/v1/platform/stats', 'Platform', 'staff', 'Sales of all venues, by Baku days', {
    permission: 'venue:create',
    query: reportQuerySchema,
  }),

  op('get', `${ADMIN}/venue`, 'Venue', 'staff', 'Settings of the venue', {
    permission: 'venue:read',
  }),
  op('put', `${ADMIN}/venue`, 'Venue', 'staff', 'Change settings', {
    permission: 'venue:update',
    body: venueSettingsSchema,
  }),
  op('put', `${ADMIN}/venue/logo`, 'Venue', 'staff', 'Upload the logo', {
    permission: 'venue:update',
    body: 'image',
  }),

  ...menuOperations(),

  op('get', `${ADMIN}/tables`, 'Tables', 'staff', 'All tables', { permission: 'table:manage' }),
  op('post', `${ADMIN}/tables`, 'Tables', 'staff', 'Add a table', {
    permission: 'table:manage',
    body: tableSchema,
    status: 201,
  }),
  op('put', `${ADMIN}/tables/:id`, 'Tables', 'staff', 'Change a table', {
    permission: 'table:manage',
    body: tableSchema,
  }),
  op('post', `${ADMIN}/tables/:id/rotate`, 'Tables', 'staff', 'New QR token, old one stops', {
    permission: 'table:manage',
  }),
  ...reservationOperations(),
  paymentOrderOperation(),
  op('put', `${ADMIN}/orders/:id/discount`, 'Orders', 'staff', 'Set or remove a discount', {
    permission: 'order:discount',
    body: orderDiscountSchema,
  }),
  ...posOperations(),
  ...stockOperations(),
  ...purchasingOperations(),
  ...financeOperations(),
  ...loyaltyOperations(),
  ...workOperations(),

  op('get', `${ADMIN}/orders`, 'Orders', 'staff', 'Open orders of the panel', {
    permission: 'order:read',
  }),
  op(
    'patch',
    `${ADMIN}/orders/:id/status`,
    'Orders',
    'staff',
    'Move an order to a new status; rejecting or cancelling a paid online order refunds it first',
    {
      permission: 'order:update_status',
      body: updateOrderStatusSchema,
    },
  ),
  op('post', `${ADMIN}/orders/:id/settle`, 'Orders', 'staff', 'Record cash or terminal payment', {
    permission: 'payment:settle',
    body: settlePaymentSchema,
  }),

  op('get', `${ADMIN}/payments`, 'Payments', 'staff', 'Payments, newest first', {
    permission: 'payment:read',
    query: paymentQuerySchema,
  }),
  op('post', `${ADMIN}/payments/:id/refund`, 'Payments', 'staff', 'Refund in full or in part', {
    permission: 'payment:refund',
    body: refundSchema,
  }),

  op('get', `${ADMIN}/reports`, 'Reports', 'staff', 'Sales of a period, by Baku days', {
    permission: 'report:read',
    query: reportQuerySchema,
  }),
  op('get', `${ADMIN}/reports/orders.csv`, 'Reports', 'staff', 'Orders of a period as CSV', {
    permission: 'report:read',
    query: reportQuerySchema,
    csv: true,
  }),
  op('get', `${ADMIN}/audit`, 'Audit', 'staff', 'Audit log, newest first', {
    permission: 'audit:read',
    query: pageQuerySchema,
  }),

  op('get', `${ADMIN}/users`, 'Staff', 'staff', 'People of the venue', {
    permission: 'user:manage',
  }),
  op('post', `${ADMIN}/users`, 'Staff', 'staff', 'Add a person with a lower role', {
    permission: 'user:manage',
    body: createUserSchema,
    status: 201,
  }),
  op('delete', `${ADMIN}/users/:id`, 'Staff', 'staff', 'Deactivate and sign out', {
    permission: 'user:manage',
  }),
  op('post', `${ADMIN}/users/:id/activate`, 'Staff', 'staff', 'Allow sign-in again', {
    permission: 'user:manage',
  }),
  op('post', `${ADMIN}/users/:id/reset-2fa`, 'Staff', 'staff', 'Remove 2FA after a lost phone', {
    permission: 'user:manage',
  }),
];

function paymentOrderOperation(): Operation {
  return op(
    'get',
    `${ADMIN}/payments/:id/order`,
    'Payments',
    'staff',
    'The order of a payment and its history',
    {
      permission: 'payment:read',
    },
  );
}

function posOperations(): Operation[] {
  const path = `${ADMIN}/pos`;
  const use = { permission: 'pos:use' } as const;
  return [
    op('get', `${path}/catalog`, 'Register', 'staff', 'Menu and tables to sell from', use),
    op('get', `${path}/shift`, 'Register', 'staff', 'The open shift (X report), or null', use),
    op('post', `${path}/shift/open`, 'Register', 'staff', 'Open a shift with the cash inside', {
      ...use,
      body: openShiftSchema,
      status: 201,
    }),
    op('post', `${path}/shift/movements`, 'Register', 'staff', 'Put cash in or take it out', {
      ...use,
      body: cashMovementSchema,
      status: 201,
    }),
    op('post', `${path}/shift/close`, 'Register', 'staff', 'Count the drawer (Z report)', {
      ...use,
      body: closeShiftSchema,
    }),
    op('get', `${path}/shifts`, 'Register', 'staff', 'Shifts, newest first', {
      permission: 'report:read',
      query: pageQuerySchema,
    }),
    op('post', `${path}/orders`, 'Register', 'staff', 'Sell at the counter or for a table', {
      ...use,
      body: posOrderSchema,
      status: 201,
    }),
    op('get', `${path}/orders/:id/receipt`, 'Register', 'staff', 'Receipt of an order', use),
  ];
}

function stockOperations(): Operation[] {
  const path = `${ADMIN}/stock`;
  const use = { permission: 'stock:manage' } as const;
  return [
    op('get', `${path}/ingredients`, 'Stock', 'staff', 'Ingredients with amounts and prices', use),
    op('post', `${path}/ingredients`, 'Stock', 'staff', 'Add an ingredient', {
      ...use,
      body: ingredientSchema,
      status: 201,
    }),
    op('put', `${path}/ingredients/:id`, 'Stock', 'staff', 'Rename it or change the warning', {
      ...use,
      body: ingredientSchema,
    }),
    op('delete', `${path}/ingredients/:id`, 'Stock', 'staff', 'Delete an unused ingredient', use),
    op('post', `${path}/ingredients/:id/movements`, 'Stock', 'staff', 'Delivery, loss or count', {
      ...use,
      body: stockChangeSchema,
      status: 201,
    }),
    op('get', `${path}/low-count`, 'Stock', 'staff', 'How many ingredients run low', use),
    op('get', `${path}/movements`, 'Stock', 'staff', 'Every change, newest first', {
      ...use,
      query: stockMovementQuerySchema,
    }),
    op('get', `${path}/recipes`, 'Stock', 'staff', 'Menu items with their recipes', use),
    op('put', `${path}/recipes/:id`, 'Stock', 'staff', 'Replace the recipe of a menu item', {
      ...use,
      body: recipeSchema,
    }),
  ];
}

function purchasingOperations(): Operation[] {
  const suppliers = `${ADMIN}/purchasing/suppliers`;
  const orders = `${ADMIN}/purchasing/orders`;
  const use = { permission: 'stock:manage' } as const;
  return [
    op('get', suppliers, 'Purchasing', 'staff', 'Suppliers and what is owed to them', use),
    op('post', suppliers, 'Purchasing', 'staff', 'Add a supplier', {
      ...use,
      body: supplierSchema,
      status: 201,
    }),
    op('put', `${suppliers}/:id`, 'Purchasing', 'staff', 'Change a supplier', {
      ...use,
      body: supplierSchema,
    }),
    op('delete', `${suppliers}/:id`, 'Purchasing', 'staff', 'Delete one without a debt', use),
    op('get', `${suppliers}/:id/entries`, 'Purchasing', 'staff', 'History of the debt', {
      ...use,
      query: pageQuerySchema,
    }),
    op('post', `${suppliers}/:id/entries`, 'Purchasing', 'staff', 'A payment or a correction', {
      ...use,
      body: supplierEntrySchema,
      status: 201,
    }),
    op('get', orders, 'Purchasing', 'staff', 'Orders to suppliers, open or closed', {
      ...use,
      query: purchaseQuerySchema,
    }),
    op('post', orders, 'Purchasing', 'staff', 'Order ingredients', {
      ...use,
      body: purchaseOrderSchema,
      status: 201,
    }),
    op('put', `${orders}/:id`, 'Purchasing', 'staff', 'Change an open order', {
      ...use,
      body: purchaseOrderSchema,
    }),
    op('post', `${orders}/:id/receive`, 'Purchasing', 'staff', 'Put what arrived into stock', {
      ...use,
      body: receivePurchaseSchema,
    }),
    op('post', `${orders}/:id/cancel`, 'Purchasing', 'staff', 'Cancel an open order', use),
  ];
}

function financeOperations(): Operation[] {
  const path = `${ADMIN}/finance`;
  const use = { permission: 'finance:manage' } as const;
  return [
    op('get', `${path}/profit`, 'Finance', 'staff', 'Revenue, costs and profit of a period', {
      ...use,
      query: reportQuerySchema,
    }),
    op('get', `${path}/expenses`, 'Finance', 'staff', 'Expenses of a period, newest first', {
      ...use,
      query: expenseQuerySchema,
    }),
    op('post', `${path}/expenses`, 'Finance', 'staff', 'Add an expense', {
      ...use,
      body: expenseSchema,
      status: 201,
    }),
    op('put', `${path}/expenses/:id`, 'Finance', 'staff', 'Correct an expense', {
      ...use,
      body: expenseSchema,
    }),
    op('delete', `${path}/expenses/:id`, 'Finance', 'staff', 'Delete an expense', use),
    op('get', `${path}/daily-report`, 'Finance', 'staff', 'Settings of the e-mailed report', use),
    op('put', `${path}/daily-report`, 'Finance', 'staff', 'Change who gets the report', {
      ...use,
      body: dailyReportSettingsSchema,
    }),
    op('get', `${path}/daily-report/preview`, 'Finance', 'staff', 'Report of today so far', {
      ...use,
      query: dailyReportPreviewSchema,
    }),
    op('post', `${path}/daily-report/test`, 'Finance', 'staff', 'E-mail it now', use),
  ];
}

function workOperations(): Operation[] {
  const path = `${ADMIN}/work`;
  const use = { permission: 'work:use' } as const;
  const manage = { permission: 'work:manage' } as const;
  const pay = { permission: 'finance:manage' } as const;
  return [
    op('get', `${path}/me`, 'Work', 'staff', 'Own hours of this month', use),
    op('post', `${path}/start`, 'Work', 'staff', 'Come to work', { ...use, status: 201 }),
    op('post', `${path}/stop`, 'Work', 'staff', 'Leave work', use),
    op('get', `${path}/team`, 'Work', 'staff', 'Hours of everyone in a period', {
      ...manage,
      query: reportQuerySchema,
    }),
    op('get', `${path}/entries`, 'Work', 'staff', 'Every stay at work, newest first', {
      ...manage,
      query: workEntryQuerySchema,
    }),
    op('post', `${path}/entries`, 'Work', 'staff', 'Write hours by hand', {
      ...manage,
      body: workEntrySchema,
      status: 201,
    }),
    op('put', `${path}/entries/:id`, 'Work', 'staff', 'Correct hours', {
      ...manage,
      body: workTimesSchema,
    }),
    op('delete', `${path}/entries/:id`, 'Work', 'staff', 'Delete hours', manage),
    op('get', `${path}/payroll`, 'Work', 'staff', 'Wages earned, paid and owed', {
      ...pay,
      query: reportQuerySchema,
    }),
    op('put', `${path}/rates/:userId`, 'Work', 'staff', 'Set the pay from a date on', {
      ...pay,
      body: payRateSchema,
    }),
    op('get', `${path}/payouts`, 'Work', 'staff', 'Wages and advances handed over', {
      ...pay,
      query: payoutQuerySchema,
    }),
    op('post', `${path}/payouts`, 'Work', 'staff', 'Record a payout', {
      ...pay,
      body: payoutSchema,
      status: 201,
    }),
    op('delete', `${path}/payouts/:id`, 'Work', 'staff', 'Delete a payout', pay),
  ];
}

function loyaltyOperations(): Operation[] {
  const path = `${ADMIN}/loyalty`;
  const customer = `${path}/customers/:id`;
  const use = { permission: 'loyalty:use' } as const;
  const manage = { permission: 'loyalty:manage' } as const;
  return [
    op('get', `${ADMIN}/orders/:id/customer`, 'Loyalty', 'staff', 'The guest of an order', use),
    op('put', `${ADMIN}/orders/:id/customer`, 'Loyalty', 'staff', 'Set the guest and the bonus', {
      ...use,
      body: setOrderCustomerSchema,
    }),
    op('get', `${path}/settings`, 'Loyalty', 'staff', 'Rules of the bonus programme', use),
    op('put', `${path}/settings`, 'Loyalty', 'staff', 'Change the rules', {
      ...manage,
      body: loyaltySettingsSchema,
    }),
    op('get', `${path}/lookup`, 'Loyalty', 'staff', 'A guest by phone number, or null', {
      ...use,
      query: customerLookupSchema,
    }),
    op('get', `${path}/customers`, 'Loyalty', 'staff', 'Guests, latest visit first', {
      ...manage,
      query: customerQuerySchema,
    }),
    op('post', `${path}/customers`, 'Loyalty', 'staff', 'Sign a guest up', {
      ...use,
      body: customerSchema,
      status: 201,
    }),
    op('put', customer, 'Loyalty', 'staff', 'Correct a name or a number', {
      ...manage,
      body: customerSchema,
    }),
    op('delete', customer, 'Loyalty', 'staff', 'Delete a guest and the bonus history', manage),
    op('post', `${customer}/adjust`, 'Loyalty', 'staff', 'Add or take bonus by hand', {
      ...manage,
      body: bonusAdjustSchema,
      status: 201,
    }),
    op('get', `${customer}/entries`, 'Loyalty', 'staff', 'Bonus history of a guest', {
      ...manage,
      query: pageQuerySchema,
    }),
  ];
}

function reservationOperations(): Operation[] {
  const path = `${ADMIN}/reservations`;
  const manage = { permission: 'reservation:manage' } as const;
  return [
    op('get', path, 'Reservations', 'staff', 'Bookings of a date range', {
      ...manage,
      query: reservationQuerySchema,
    }),
    op(
      'get',
      `${path}/pending-count`,
      'Reservations',
      'staff',
      'Bookings waiting for an answer',
      manage,
    ),
    op('post', path, 'Reservations', 'staff', 'A booking taken on the phone, confirmed', {
      ...manage,
      body: reservationSchema,
      status: 201,
    }),
    op(
      'patch',
      `${path}/:id/status`,
      'Reservations',
      'staff',
      'Confirm, decline or mark a booking',
      {
        ...manage,
        body: reservationStatusSchema,
      },
    ),
  ];
}

function menuOperations(): Operation[] {
  const menu = `${ADMIN}/menu`;
  const manage = { permission: 'menu:manage' } as const;
  return [
    op('get', menu, 'Menu', 'staff', 'Whole menu with hidden parts', manage),
    op('post', `${menu}/categories`, 'Menu', 'staff', 'Add a category', {
      ...manage,
      body: categorySchema,
      status: 201,
    }),
    op('put', `${menu}/categories/order`, 'Menu', 'staff', 'Reorder categories', {
      ...manage,
      body: reorderSchema,
    }),
    op('put', `${menu}/items/order`, 'Menu', 'staff', 'Reorder items of a category', {
      ...manage,
      body: reorderSchema,
    }),
    op('put', `${menu}/categories/:id`, 'Menu', 'staff', 'Change a category', {
      ...manage,
      body: categorySchema,
    }),
    op('delete', `${menu}/categories/:id`, 'Menu', 'staff', 'Delete an empty category', manage),
    op('post', `${menu}/items`, 'Menu', 'staff', 'Add an item', {
      ...manage,
      body: menuItemSchema,
      status: 201,
    }),
    op('put', `${menu}/items/:id`, 'Menu', 'staff', 'Change an item', {
      ...manage,
      body: menuItemSchema,
    }),
    op('put', `${menu}/items/:id/image`, 'Menu', 'staff', 'Upload the picture', {
      ...manage,
      body: 'image',
    }),
    op('delete', `${menu}/items/:id`, 'Menu', 'staff', 'Delete an item', manage),
  ];
}

const jsonSchema = (schema: z.ZodType) =>
  z.toJSONSchema(schema, { target: 'openapi-3.0', io: 'input', unrepresentable: 'any' });

const ENVELOPE = {
  type: 'object',
  required: ['success', 'data', 'error'],
  properties: {
    success: { type: 'boolean' },
    data: { nullable: true },
    error: {
      type: 'object',
      nullable: true,
      required: ['code', 'message'],
      properties: { code: { type: 'string' }, message: { type: 'string' } },
    },
  },
};

function queryParameters(schema: z.ZodType) {
  const { properties = {}, required = [] } = jsonSchema(schema) as {
    properties?: Record<string, object>;
    required?: string[];
  };
  return Object.entries(properties).map(([name, value]) => ({
    name,
    in: 'query',
    required: required.includes(name),
    schema: value,
  }));
}

function toOperation(o: Operation) {
  const params: Record<string, unknown>[] = [...o.path.matchAll(/:(\w+)/g)].map(([, name]) => ({
    name,
    in: 'path',
    required: true,
    schema: name === 'id' ? { type: 'string', pattern: '^[0-9a-f]{24}$' } : { type: 'string' },
  }));
  if (o.path.startsWith(ADMIN)) {
    params.push({
      name: 'X-Venue-Id',
      in: 'header',
      required: false,
      schema: { type: 'string', pattern: '^[0-9a-f]{24}$' },
      description: 'super_admin only: the venue to work in. Ignored for other roles',
    });
  }
  const unsafe = o.method !== 'get';
  const security =
    o.access === 'staff'
      ? [unsafe ? { accessCookie: [], csrfHeader: [] } : { accessCookie: [] }]
      : o.access === 'table'
        ? [{ tableCookie: [] }]
        : [];
  const success = o.csv
    ? { content: { 'text/csv': { schema: { type: 'string' } } } }
    : { content: { 'application/json': { schema: { $ref: '#/components/schemas/Envelope' } } } };
  return {
    tags: [o.tag],
    summary: o.summary,
    ...(o.permission ? { description: `Permission: \`${o.permission}\`` } : {}),
    security,
    parameters: [...params, ...(o.query ? queryParameters(o.query) : [])],
    ...(o.body === 'image'
      ? {
          requestBody: {
            required: true,
            content: Object.fromEntries(
              ['image/jpeg', 'image/png', 'image/webp'].map((type) => [
                type,
                { schema: { type: 'string', format: 'binary' } },
              ]),
            ),
          },
        }
      : o.body
        ? {
            requestBody: {
              required: true,
              content: { 'application/json': { schema: jsonSchema(o.body) } },
            },
          }
        : {}),
    responses: {
      [String(o.status ?? 200)]: { description: 'Success', ...success },
      '4XX': { $ref: '#/components/responses/Error' },
      '5XX': { $ref: '#/components/responses/Error' },
    },
  };
}

export const toOpenApiPath = (path: string): string => path.replace(/:(\w+)/g, '{$1}');

let cached: object | undefined;

export function openApiDocument(): object {
  if (cached) return cached;
  const paths: Record<string, Record<string, unknown>> = {};
  for (const o of OPERATIONS) {
    (paths[toOpenApiPath(o.path)] ??= {})[o.method] = toOperation(o);
  }
  cached = {
    openapi: '3.0.3',
    info: {
      title: 'QR Pay Menu API',
      version: '1.0.0',
      description: [
        'Every answer is `{ success, data, error: { code, message } }`. Money is an integer in',
        'qəpik. Requests that change data need the `X-CSRF-Token` header, whose value is in the',
        '`qp_csrf` cookie. Live updates use Socket.IO at `/api/socket.io`, namespaces `/admin`',
        'and `/customer`.',
      ].join(' '),
    },
    servers: [{ url: '/' }],
    paths,
    components: {
      schemas: { Envelope: ENVELOPE },
      responses: {
        Error: {
          description: 'Failure, with a machine readable code',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/Envelope' } } },
        },
      },
      securitySchemes: {
        accessCookie: { type: 'apiKey', in: 'cookie', name: 'qp_access' },
        csrfHeader: { type: 'apiKey', in: 'header', name: 'X-CSRF-Token' },
        tableCookie: { type: 'apiKey', in: 'cookie', name: 'qp_table' },
      },
    },
  };
  return cached;
}
