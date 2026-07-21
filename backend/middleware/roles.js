module.exports = (...permittedRoles) => {
  return (req, res, next) => {
    if (!req.user || !req.user.role) {
      return res.status(403).json({ message: 'Access forbidden: Role unauthenticated' });
    }

    if (permittedRoles.includes(req.user.role)) {
      next();
    } else {
      res.status(403).json({ message: 'Access forbidden: Insufficient permissions' });
    }
  };
};
