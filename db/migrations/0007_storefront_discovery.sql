-- Discovery box selection kept on the server-side cart until checkout (R13.01–R13.02).
ALTER TABLE carts ADD COLUMN discovery jsonb;  -- {"componentSkuIds":[..], "branchId": n}
