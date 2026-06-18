import User from '../models/user.js'
import Lead from '../models/lead.js'
import { createError } from '../utils/error.js'
import bcrypt from 'bcryptjs'
import validator from 'validator'


const allowedUserUpdateFields = ['firstName', 'lastName', 'username', 'phone', 'city', 'CNIC', 'email']

const buildUserUpdatePayload = (body) => {
    return allowedUserUpdateFields.reduce((payload, field) => {
        if (Object.prototype.hasOwnProperty.call(body, field)) {
            payload[field] = typeof body[field] === 'string' ? body[field].trim() : body[field]
        }
        return payload
    }, {})
}

const validateUserData = ({ username, phone, email }) => {
    if (!username || typeof username !== 'string' || username.trim().length < 3) {
        return 'Username must be at least 3 characters long'
    }

    if (!phone || typeof phone !== 'string' || !validator.isLength(phone.trim(), { min: 7, max: 15 })) {
        return 'Phone must be between 7 and 15 characters long'
    }

    if (email && !validator.isEmail(email)) {
        return 'Email is invalid'
    }

    return null
}

const validateRequiredName = (value, fieldName) => {
    if (!value || typeof value !== 'string' || value.trim().length < 2) {
        return `${fieldName} must be at least 2 characters long`
    }

    return null
}

const validateCreateEmployeeData = ({ firstName, lastName, username, phone, email, password }) => {
    const firstNameError = validateRequiredName(firstName, 'First name')
    if (firstNameError) return firstNameError

    const lastNameError = validateRequiredName(lastName, 'Last name')
    if (lastNameError) return lastNameError

    const userDataError = validateUserData({ username, phone, email })
    if (userDataError) return userDataError

    if (!password || typeof password !== 'string' || password.length < 6) {
        return 'Password must be at least 6 characters long'
    }

    return null
}

const validateCreateClientData = ({ firstName, lastName, username, phone, email }) => {
    const firstNameError = validateRequiredName(firstName, 'First name')
    if (firstNameError) return firstNameError

    const lastNameError = validateRequiredName(lastName, 'Last name')
    if (lastNameError) return lastNameError

    return validateUserData({ username, phone, email })
}

const validateUpdateUserData = ({ firstName, lastName, username, phone, email }) => {
    if (firstName !== undefined) {
        const firstNameError = validateRequiredName(firstName, 'First name')
        if (firstNameError) return firstNameError
    }

    if (lastName !== undefined) {
        const lastNameError = validateRequiredName(lastName, 'Last name')
        if (lastNameError) return lastNameError
    }

    return validateUserData({ username, phone, email })
}

export const getUsers = async (req, res, next) => {
    try {

        const users = await User.find()
        res.status(200).json({ result: users, message: 'users fetched seccessfully', success: true })

    } catch (err) {
        next(createError(500, err.message))

    }
}

export const getUser = async (req, res, next) => {
    try {

        const { userId } = req.params
        const findedUser = await User.findById(userId)
        if (!findedUser) return next(createError(401, 'User not exist'))

        res.status(200).json({ result: findedUser, message: 'user fetched seccessfully', success: true })

    } catch (err) {
        next(createError(500, err.message))

    }
}

export const filterUser = async (req, res, next) => {
    const { startingDate, endingDate, ...filters } = req.query;
    try {
        let query = await User.find(filters)

        // Check if startingDate is provided and valid
        if (startingDate && isValidDate(startingDate)) {
            const startDate = new Date(startingDate);
            startDate.setHours(0, 0, 0, 0);

            // Add createdAt filtering for startingDate
            query = query.where('createdAt').gte(startDate);
        }

        // Check if endingDate is provided and valid
        if (endingDate && isValidDate(endingDate)) {
            const endDate = new Date(endingDate);
            endDate.setHours(23, 59, 59, 999);

            // Add createdAt filtering for endingDate
            if (query.model.modelName === 'User') { // Check if the query has not been executed yet
                query = query.where('createdAt').lte(endDate);
            }
        }
        if (query.length > 0) {
            query = await query.populate('userId').exec();
        }
        res.status(200).json({ result: query });

    } catch (error) {
        next(createError(500, error.message));
    }
};


export const getClients = async (req, res, next) => {
    try {

        const findedClients = await User.find({ role: 'client' })
        res.status(200).json({ result: findedClients, message: 'clients fetched seccessfully', success: true })

    } catch (err) {
        next(createError(500, err.message))

    }
}

export const getEmployeeClients = async (req, res, next) => {
    try {
        let allClients = await User.find({ role: 'client' })
        const employeeLeads = await Lead.find({ allocatedTo: { $in: req.user?._id }, isArchived: false })

        // Filter clients based on the condition
        allClients = allClients.filter((client) => {
            return employeeLeads.findIndex(lead => lead.clientPhone.toString() === client.phone.toString()) !== -1
        });

        res.status(200).json({ result: allClients, message: 'clients fetched successfully', success: true });
    } catch (err) {
        next(createError(500, err.message));
    }
};

export const getEmployees = async (req, res, next) => {
    try {

        const findedEmployees = await User.find({ role: 'employee' })
        res.status(200).json({ result: findedEmployees, message: 'employees fetched seccessfully', success: true })

    } catch (err) {
        next(createError(500, err.message))
    }
}

export const createClient = async (req, res, next) => {
    try {

        const clientData = buildUserUpdatePayload(req.body)
        const validationError = validateCreateClientData(clientData)
        if (validationError) return next(createError(400, validationError))

        const findedUsername = await User.findOne({ username: clientData.username })
        if (Boolean(findedUsername)) return next(createError(400, 'Username already exist'))

        if (clientData.email) {
            const findedEmail = await User.findOne({ email: clientData.email })
            if (Boolean(findedEmail)) return next(createError(400, 'Email already exist'))
        }

        const result = await User.create({ ...clientData, role: 'client' })
        res.status(200).json({ result, message: 'client created seccessfully', success: true })

    } catch (err) {
        next(createError(500, err.message))
    }
}
export const createEmployee = async (req, res, next) => {
    try {

        const { password } = req.body
        const employeeData = buildUserUpdatePayload(req.body)
        const validationError = validateCreateEmployeeData({ ...employeeData, password })
        if (validationError) return next(createError(400, validationError))

        const findedUser = await User.findOne({ username: employeeData.username })
        if (Boolean(findedUser)) return next(createError(400, 'Username already exist'))

        if (employeeData.email) {
            const findedEmail = await User.findOne({ email: employeeData.email })
            if (Boolean(findedEmail)) return next(createError(400, 'Email already exist'))
        }

        const hashedPassword = await bcrypt.hash(password, 12)

        const result = await User.create({ ...employeeData, password: hashedPassword, role: 'employee' })
        res.status(200).json({ result, message: 'employee created seccessfully', success: true })

    } catch (err) {
        next(createError(500, err.message))
    }
}

export const updateRole = async (req, res, next) => {
    try {

        const { userId } = req.params
        const { role } = req.body

        const findedUser = await User.findById(userId)
        if (!findedUser) return next(createError(401, 'User not exist'))

        const updatedUser = await User.findByIdAndUpdate(userId, { role }, { new: true })
        res.status(200).json({ reuslt: updatedUser, message: 'Role updated successfully', success: true })

    } catch (err) {
        next(createError(500, err.message))
    }
}

export const updateUser = async (req, res, next) => {
    try {

        const { userId } = req.params
        if (!validator.isMongoId(userId)) return next(createError(400, 'Invalid user id'))

        const findedUser = await User.findById(userId)
        if (!findedUser) return next(createError(404, 'User not exist'))

        const updatePayload = buildUserUpdatePayload(req.body)
        if (Object.keys(updatePayload).length === 0) return next(createError(400, 'No valid fields provided for update'))

        const validationError = validateUpdateUserData({
            firstName: updatePayload.firstName,
            lastName: updatePayload.lastName,
            username: updatePayload.username ?? findedUser.username,
            phone: updatePayload.phone ?? findedUser.phone,
            email: Object.prototype.hasOwnProperty.call(updatePayload, 'email') ? updatePayload.email : '',
        })
        if (validationError) return next(createError(400, validationError))

        if (updatePayload.username && updatePayload.username !== findedUser.username) {
            const usernameExists = await User.findOne({ username: updatePayload.username, _id: { $ne: userId } })
            if (usernameExists) return next(createError(400, 'Username already exist'))
        }

        if (updatePayload.email && updatePayload.email !== findedUser.email) {
            const emailExists = await User.findOne({ email: updatePayload.email, _id: { $ne: userId } })
            if (emailExists) return next(createError(400, 'Email already exist'))
        }

        const updatedUser = await User.findByIdAndUpdate(userId, { $set: updatePayload }, { new: true, runValidators: true })
        res.status(200).json({ result: updatedUser, message: 'User updated successfully', success: true })

    } catch (err) {
        next(createError(500, err.message))
    }
}

export const deleteUser = async (req, res, next) => {
    try {
        const { userId } = req.params
        const findedUser = await User.findById(userId)
        if (!findedUser) return next(createError(400, 'User not exist'))

        const deletedUser = await User.findByIdAndDelete(userId)
        res.status(200).json({ result: deletedUser, message: 'User deleted successfully', success: true })

    } catch (err) {
        next(createError(500, err.message))
    }
}

export const deleteWholeCollection = async (req, res, next) => {
    try {

        const result = await User.deleteMany()
        res.status(200).json({ result, message: 'User collection deleted successfully', success: true })

    } catch (err) {
        next(createError(500, err.message))
    }
}
