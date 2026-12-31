# Order pipeline (read from order.js)
Source: https://cdn-cms-s-8-4.f-static.net/manager/ai_app_builder/v3/assets/js/order.js?t=css_y254_68126385&w=12628404

1. **Choose options.** Size, frame colour, figure count (1-10), pickup or delivery. Total = size price + 50 x (figures - 1) + delivery fee.
2. **Optional photo.** Checked in the browser: image type or allowed extension, up to 20 MB.
3. **Validate on submit.** Size, first name, email format, phone, and address if delivery.
4. **Upload photo** (if chosen): `PluginsSystem.uploadFile`, which returns `file_url`. A failed upload stops the order.
5. **Create order:** `OrderSystem.submitProductOrder(sizeUid, fields, customer)`.
   Fields: fulfillment, size, figures, extra-figure fee, dimensions, frame, delivery fee, total, address, phone, notes, photo link.
6. **Order number:** `orderID` from the platform, otherwise a local `SB-XXXXXX`.
7. **Notify:** `ServerFunction.call('notify_order', ...)` (emails the studio and customer). A failure here is ignored silently.
8. **Confirm:** shows the order number and a pre-filled WhatsApp message; redirects to `paymentUrl` if the platform returns one.

Not visible from outside: the server code of `notify_order`, the platform's order and upload handling, payment settings, and stored orders.
