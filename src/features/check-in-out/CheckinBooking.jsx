import styled from "styled-components";
import BookingDataBox from "../../features/bookings/BookingDataBox";

import Row from "../../ui/Row";
import Heading from "../../ui/Heading";
import ButtonGroup from "../../ui/ButtonGroup";
import Button from "../../ui/Button";
import ButtonText from "../../ui/ButtonText";
import Spinner from "../../ui/Spinner";

import { useMoveBack } from "../../hooks/useMoveBack";
import { useBooking } from "../bookings/useBooking";
import { useEffect, useState } from "react";
import Checkbox from "../../ui/Checkbox";
import { formatCurrency } from "../../utils/helpers";
import { useCheckin } from "./useCheckin";
import { useSettings } from "../settings/useSettings";

const Box = styled.div`
  background-color: var(--color-grey-0);
  border: 1px solid var(--color-grey-100);
  border-radius: var(--border-radius-md);
  padding: 2.4rem 4rem;
`;

function CheckinBooking() {
  const [confirmPaid, setConfirmPaid] = useState(false);
  const [addBreakfast, setAddBreakfast] = useState(false);
  const [addBabySitter, setAddBabySitter] = useState(false);
  const [addTransport, setAddTransport] = useState(false);
  const { booking, isLoading } = useBooking();
  const { settings, isLoading: isLoadingSettings } = useSettings();

  useEffect(() => setConfirmPaid(booking?.isPaid ?? false), [booking]);

  const moveBack = useMoveBack();
  const { checkin, isCheckingIn } = useCheckin();

  if (isLoading || isLoadingSettings) return <Spinner />;

  const {
    id: bookingId,
    guests,
    totalPrice,
    numGuests,
    hasBreakfast,
    hasBabySitter,
    hasTransportVip,
    numNights,
  } = booking;
  const optionalBreakfastPrice =
    settings.breakfastPrice * numNights * numGuests;
  const optionalhasBabySitter = settings.babySitterPrice * numNights;

  const optionalhasTransportVip = settings.transportVip;

  function handleCheckin() {
    if (!confirmPaid) return;

    if (addBreakfast) {
      checkin({
        bookingId,
        breakfast: {
          hasBreakfast: true,
          extrasPrice: optionalBreakfastPrice,
          totalPrice: totalPrice + optionalBreakfastPrice,
        },
      });
    } else {
      checkin({ bookingId, breakfast: {} });
    }
    if (addBabySitter) {
      checkin({
        bookingId,
        babysitter: {
          hasBabySitter: true,
          extrasPrice: optionalhasBabySitter,
          totalPrice: totalPrice + optionalhasBabySitter,
        },
      });
    } else {
      checkin({ bookingId, babysitter: {} });
    }
    if (addTransport) {
      checkin({
        bookingId,
        transport: {
          hasTransportVip: true,
          extrasPrice: optionalhasTransportVip,
          totalPrice: totalPrice + optionalhasTransportVip,
        },
      });
    } else {
      checkin({ bookingId, transport: {} });
    }
  }

  return (
    <>
      <Row type="horizontal">
        <Heading as="h1">Check in booking #{bookingId}</Heading>
        <ButtonText onClick={moveBack}>&larr; Back</ButtonText>
      </Row>

      <BookingDataBox booking={booking} />

      {!hasBreakfast && (
        <Box>
          <Checkbox
            checked={addBreakfast}
            onChange={() => {
              setAddBreakfast((add) => !add);
              setConfirmPaid(false);
            }}
            id="breakfast"
          >
            Want to add breakfast for {formatCurrency(optionalBreakfastPrice)}?
          </Checkbox>
        </Box>
      )}
      {!hasBabySitter && (
        <Box>
          <Checkbox
            checked={addBabySitter}
            onChange={() => {
              setAddBabySitter((add) => !add);
              setConfirmPaid(false);
            }}
            id="babysitter"
          >
            Want to add baby-sitter for {formatCurrency(optionalhasBabySitter)}?
          </Checkbox>
        </Box>
      )}
      {!hasTransportVip && (
        <Box>
          <Checkbox
            checked={addTransport}
            onChange={() => {
              setAddTransport((add) => !add);
              setConfirmPaid(false);
            }}
            id="transport"
          >
            Want to add VIP airport transport for{" "}
            {formatCurrency(optionalhasTransportVip)}?
          </Checkbox>
        </Box>
      )}

      <Box>
        <Checkbox
          checked={confirmPaid}
          onChange={() => setConfirmPaid((confirm) => !confirm)}
          disabled={confirmPaid || isCheckingIn}
          id="confirm"
        >
          I confirm that {guests.fullName} has paid the total amount of{" "}
          {formatCurrency(
            totalPrice +
              (addBreakfast ? optionalBreakfastPrice : 0) +
              (addBabySitter ? optionalhasBabySitter : 0) +
              (addTransport ? optionalhasTransportVip : 0)
          )}
          {addBreakfast || addBabySitter || addTransport
            ? ` (${formatCurrency(totalPrice)}` +
              (addBreakfast
                ? ` + ${formatCurrency(optionalBreakfastPrice)}`
                : "") +
              (addBabySitter
                ? ` + ${formatCurrency(optionalhasBabySitter)}`
                : "") +
              (addTransport
                ? ` + ${formatCurrency(optionalhasTransportVip)}`
                : "") +
              ")"
            : ""}
        </Checkbox>
      </Box>

      <ButtonGroup>
        <Button onClick={handleCheckin} disabled={!confirmPaid || isCheckingIn}>
          Check in booking #{bookingId}
        </Button>
        <Button variation="secondary" onClick={moveBack}>
          Back
        </Button>
      </ButtonGroup>
    </>
  );
}

export default CheckinBooking;
