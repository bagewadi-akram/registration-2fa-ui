"use strict";

/* =========================================
   HARBOR WORKSPACE
   Registration and 2FA Validation
========================================= */


/* =========================================
   1. DOM ELEMENTS
========================================= */

const registration = document.querySelector("#registration");
const verification = document.querySelector("#otp-form");

const registrationSection = document.querySelector("#registration-section");
const verificationSection = document.querySelector("#verification");

const feedback = document.querySelector("#feedback");

const testingPanel = document.querySelector("#testing-panel");
const testCodeDisplay = document.querySelector("#test-code");

const nameInput = document.querySelector("#name");
const emailInput = document.querySelector("#email");
const passwordInput = document.querySelector("#password");
const confirmInput = document.querySelector("#confirm");
const termsInput = document.querySelector("#terms");
const otpInput = document.querySelector("#otp");


/* =========================================
   2. STATE
========================================= */

let challengeId = null;


/* =========================================
   3. FIELD ERROR HANDLING
========================================= */

function showError(input, message) {
    const errorElement = document.querySelector(`#${input.id}-error`);

    input.classList.add("input-invalid");
    input.setAttribute("aria-invalid", "true");

    errorElement.textContent = message;
}


function clearError(input) {
    const errorElement = document.querySelector(`#${input.id}-error`);

    input.classList.remove("input-invalid");
    input.removeAttribute("aria-invalid");

    errorElement.textContent = "";
}


function clearAllErrors() {
    [
        nameInput,
        emailInput,
        passwordInput,
        confirmInput,
        termsInput,
        otpInput
    ].forEach(clearError);
}


/* =========================================
   4. GENERAL FEEDBACK
========================================= */

function showFeedback(message, type = "error") {
    feedback.textContent = message;
    feedback.className = `feedback ${type}`;
}


function clearFeedback() {
    feedback.textContent = "";
    feedback.className = "feedback";
}


/* =========================================
   5. EMAIL VALIDATION
========================================= */

function isValidEmail(email) {
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    return (
        email.length <= 254 &&
        emailPattern.test(email)
    );
}


/* =========================================
   6. REGISTRATION VALIDATION
========================================= */

function validateRegistration() {

    clearAllErrors();
    clearFeedback();

    let isValid = true;

    const name = nameInput.value.trim();
    const email = emailInput.value.trim();

    const password = passwordInput.value;
    const confirm = confirmInput.value;


    // Full name validation

    if (name.length < 2 || name.length > 80) {

        showError(
            nameInput,
            "Name must contain between 2 and 80 characters."
        );

        isValid = false;
    }


    // Email validation

    if (!isValidEmail(email)) {

        showError(
            emailInput,
            "Please enter a valid email address."
        );

        isValid = false;
    }


    // Password validation

    if (
        password.length < 8 ||
        password.length > 64 ||
        !/[A-Za-z]/.test(password) ||
        !/[0-9]/.test(password)
    ) {

        showError(
            passwordInput,
            "Password must be 8–64 characters and contain a letter and a number."
        );

        isValid = false;
    }


    // Confirm password validation

    if (confirm !== password || confirm.length === 0) {

        showError(
            confirmInput,
            "Passwords do not match."
        );

        isValid = false;
    }


    // Terms validation

    if (!termsInput.checked) {

        showError(
            termsInput,
            "You must agree to the workspace terms."
        );

        isValid = false;
    }


    return isValid;
}


/* =========================================
   7. API REQUEST HELPER
========================================= */

async function apiRequest(endpoint, data) {

    const response = await fetch(endpoint, {

        method: "POST",

        headers: {
            "Content-Type": "application/json"
        },

        body: JSON.stringify(data)

    });

    let result;

    try {
        result = await response.json();
    } catch {
        throw new Error("Invalid server response.");
    }

    if (!response.ok) {
        throw new Error(result.error || "Something went wrong.");
    }

    return result;
}


/* =========================================
   8. REGISTRATION SUBMISSION
========================================= */

registration.addEventListener("submit", async (event) => {

    event.preventDefault();

    if (!validateRegistration()) {

        showFeedback(
            "Please correct the highlighted fields."
        );

        const firstInvalid = registration.querySelector(
            ".input-invalid"
        );

        firstInvalid?.focus();

        return;
    }


    const submitButton = registration.querySelector(
        'button[type="submit"]'
    );

    submitButton.disabled = true;
    submitButton.textContent = "Please wait...";

    clearFeedback();


    try {

        // Request a local verification challenge.
        // Passwords and registration details are never transmitted.

        const result = await apiRequest(
            "/api/challenge",
            {}
        );


        if (
            typeof result.challenge_id !== "string" ||
            typeof result.test_code !== "string" ||
            !/^[0-9]{6}$/.test(result.test_code)
        ) {
            throw new Error("Invalid challenge response.");
        }


        // Store challenge ID in memory.

        challengeId = result.challenge_id;


        // Display dynamically generated test code.

        testCodeDisplay.textContent = result.test_code;

        testingPanel.hidden = false;


        // Move to verification screen.

        registrationSection.hidden = true;
        verificationSection.hidden = false;

        showFeedback(
            "Registration details validated. Please verify your identity.",
            "success"
        );

        otpInput.focus();

    } catch (error) {

        showFeedback(
            error.message || "Unable to connect to the server."
        );

    } finally {

        submitButton.disabled = false;
        submitButton.innerHTML = 'Continue <span aria-hidden="true">→</span>';

    }

});


/* =========================================
   9. OTP INPUT HANDLING
========================================= */

otpInput.addEventListener("input", () => {

    // Keep only ASCII digits and maximum six characters.

    otpInput.value = otpInput.value
        .replace(/[^0-9]/g, "")
        .slice(0, 6);

    clearError(otpInput);
    clearFeedback();

});


/* =========================================
   10. OTP VERIFICATION
========================================= */

verification.addEventListener("submit", async (event) => {

    event.preventDefault();

    clearError(otpInput);
    clearFeedback();


    const code = otpInput.value;

    if (!/^[0-9]{6}$/.test(code)) {

        showError(
            otpInput,
            "Enter a valid six-digit verification code."
        );

        showFeedback("Please enter all six digits.");

        otpInput.focus();

        return;
    }


    if (!challengeId) {

        showFeedback(
            "Verification session is unavailable. Please register again."
        );

        return;
    }


    const submitButton = verification.querySelector(
        'button[type="submit"]'
    );

    submitButton.disabled = true;
    submitButton.textContent = "Verifying...";


    try {

        const result = await apiRequest(
            "/api/verify",
            {
                challenge_id: challengeId,
                code: code
            }
        );


        if (result.verified === true) {

            challengeId = null;

            testingPanel.hidden = true;

            verification.reset();

            showFeedback(
                "Identity verified successfully!",
                "success"
            );

            submitButton.textContent = "Verified";

            submitButton.disabled = true;

            return;
        }

        throw new Error("Verification failed.");

    } catch (error) {

        showFeedback(
            error.message || "Unable to verify your code."
        );

        otpInput.focus();

    } finally {

        if (challengeId !== null) {

            submitButton.disabled = false;

            submitButton.innerHTML =
                'Verify code <span aria-hidden="true">→</span>';

        }

    }

});


/* =========================================
   11. CLEAR ERRORS WHILE TYPING
========================================= */

[
    nameInput,
    emailInput,
    passwordInput,
    confirmInput
].forEach((input) => {

    input.addEventListener("input", () => {

        clearError(input);

        clearFeedback();

    });

});


termsInput.addEventListener("change", () => {

    clearError(termsInput);

    clearFeedback();

});