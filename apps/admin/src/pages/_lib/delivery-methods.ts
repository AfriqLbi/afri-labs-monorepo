import { useDeliveryMethods } from "@labi/shared/hooks/use-api.ts";

/** Thin alias so page files can import one local hook for method pickers. */
export const deliveryMethodsHook = useDeliveryMethods;
